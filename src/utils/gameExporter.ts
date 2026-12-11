/**
 * VN Studio - Game Exporter & Multi-Platform Distribution Engine
 * Builds certified, production-ready distribution packages for:
 * 1. PC Local Installer & Standalone Offline Runner (Windows .bat, Mac/Linux .sh, Desktop Shortcut Installer)
 * 2. Indie Web Stores (Itch.io, Click Jogos, Game Jolt, Newgrounds)
 * 3. YouTube Games (YouTube Playables SDK certified with audio/lifecycle/cloud save hooks)
 * 4. Steamworks / Desktop Indie (Electron scaffold ready for SteamPipe / Windows .exe / macOS / Linux)
 */

import JSZip from 'jszip';
import { VNProject } from '../types/vn';
import { VNAssetLibrary } from '../types/assets';
import {
  PRESET_BACKGROUNDS,
  PRESET_CHARACTERS,
  ASSET_MANSION,
  DEFAULT_STUDIO_INTRO_VIDEO,
  normalizeAssetPath,
  validateAndRepairVNProject,
} from './fallbackRegistry';
import { getAssetLibrary } from './assetLibraryStorage';

export type ExportPlatform = 'local-pc' | 'itch-web' | 'youtube-playables' | 'steam-desktop' | 'single-html';

export interface ExportOptions {
  platform: ExportPlatform;
  includeDevDocs?: boolean;
  gameVersion?: string;
  enableYouTubeSdk?: boolean;
  authorWebsite?: string;
}

export interface CharacterExpressionExportEntry {
  id: string;
  name: string;
  avatar: string;
  expressions: Record<string, string>;
}

export type CharacterExpressionsExportMap = Record<string, CharacterExpressionExportEntry>;

export interface GenerateHtmlOptions {
  assetLibrary?: VNAssetLibrary;
  characterExpressions?: CharacterExpressionsExportMap;
}

export interface PortabilityIssue {
  severity: 'warning' | 'error';
  kind: 'external_url' | 'relative_local_asset' | 'missing_ref';
  path: string;
  url: string;
  message: string;
}

export interface PortabilityAuditReport {
  portableOfflineHtml: boolean;
  portableZipBundle: boolean;
  localAssetsToBundle: string[];
  externalUrls: string[];
  issues: PortabilityIssue[];
}

/**
 * Safely serializes any JSON value for embedding inside an inline HTML <script> tag.
 * Escapes '<', '>', '&', U+2028, and U+2029 so literal text like "</script>" or "<!--"
 * can never break out of script tags or inject HTML.
 */
export function safeSerializeJsonForHtmlScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function buildPresetUrlMap(): Record<string, string> {
  const map: Record<string, string> = {};
  PRESET_BACKGROUNDS.forEach((b) => {
    map[b.id] = b.url;
  });
  PRESET_CHARACTERS.forEach((c) => {
    map[c.id] = c.avatar;
  });
  return map;
}

function isLocalRelativeAssetPath(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://')
  ) {
    return false;
  }
  return (
    trimmed.startsWith('/src/') ||
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('src/') ||
    trimmed.startsWith('assets/')
  );
}

function resolveKnownAssetOrPreset(raw?: string): string {
  if (!raw) return '';
  const presetMap = buildPresetUrlMap();
  if (raw in presetMap) return presetMap[raw];
  return normalizeAssetPath(raw);
}

/**
 * Extracts character avatars and all expression sprites (neutral, happy, serious, shocked, sad, blush)
 * referenced by the project from the Asset Library and built-in presets.
 */
export function extractCharacterExpressionsMap(
  project: VNProject,
  library?: VNAssetLibrary
): CharacterExpressionsExportMap {
  let effectiveLib = library;
  if (!effectiveLib) {
    try {
      if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
        effectiveLib = getAssetLibrary();
      }
    } catch {
      effectiveLib = undefined;
    }
  }

  const out: CharacterExpressionsExportMap = {};
  const registerEntry = (id: string, name: string, avatar: string, expressions?: Record<string, string | undefined>) => {
    const cleanExpr: Record<string, string> = {};
    if (expressions) {
      Object.entries(expressions).forEach(([k, val]) => {
        if (typeof val === 'string' && val.trim()) {
          cleanExpr[k] = normalizeAssetPath(val.trim());
        }
      });
    }
    const normAvatar = normalizeAssetPath(avatar || '');
    if (!cleanExpr.neutral && normAvatar) {
      cleanExpr.neutral = normAvatar;
    }
    const entry: CharacterExpressionExportEntry = {
      id,
      name,
      avatar: normAvatar,
      expressions: cleanExpr,
    };
    if (id) out[id] = entry;
    if (name) out[name.toLowerCase()] = entry;
  };

  PRESET_CHARACTERS.forEach((p) => {
    registerEntry(p.id, p.name, p.avatar);
  });

  if (effectiveLib?.characters) {
    effectiveLib.characters.forEach((c) => {
      registerEntry(c.id, c.name, c.avatar, c.expressions as Record<string, string | undefined> | undefined);
    });
  }

  // Also ensure stage characters' images are indexed if not present
  (project.scenes || []).forEach((s) => {
    (s.charactersOnStage || []).forEach((c) => {
      if (c.characterId && !out[c.characterId] && c.characterImage) {
        registerEntry(c.characterId, c.name, c.characterImage);
      }
    });
  });

  return out;
}

/**
 * Scans all media dependencies (including studio intro video, character expressions, layers, custom SFX, items, and endings)
 * to report external non-offline URLs, local assets requiring ZIP/inline materialization, and missing refs BEFORE export.
 */
export function auditProjectPortability(
  project: VNProject,
  library?: VNAssetLibrary
): PortabilityAuditReport {
  const issues: PortabilityIssue[] = [];
  const localAssetsSet = new Set<string>();
  const externalUrlsSet = new Set<string>();
  const charExprMap = extractCharacterExpressionsMap(project, library);

  const inspectUrl = (path: string, rawUrl?: string, allowEmpty = false) => {
    if (!rawUrl || !rawUrl.trim()) {
      if (!allowEmpty) {
        issues.push({
          severity: 'warning',
          kind: 'missing_ref',
          path,
          url: '',
          message: `Recurso ausente em "${path}". Será usado fallback visual padrão.`,
        });
      }
      return;
    }

    const resolved = resolveKnownAssetOrPreset(rawUrl.trim());
    if (resolved.startsWith('http://') || resolved.startsWith('https://')) {
      externalUrlsSet.add(resolved);
      issues.push({
        severity: 'warning',
        kind: 'external_url',
        path,
        url: resolved,
        message: `URL externa (${resolved}) em "${path}" exige acesso à internet em tempo de execução e não é 100% offline.`,
      });
      return;
    }

    if (isLocalRelativeAssetPath(resolved)) {
      const normalized = resolved.startsWith('/') ? resolved : `/${resolved}`;
      localAssetsSet.add(normalized);
      issues.push({
        severity: 'warning',
        kind: 'relative_local_asset',
        path,
        url: normalized,
        message: `Asset relativo local (${normalized}) em "${path}" requer empacotamento no ZIP ou materialização inline para funcionar fora do servidor de desenvolvimento.`,
      });
    }
  };

  inspectUrl('thumbnail', project.thumbnail, true);
  inspectUrl('titleScreen.background', project.titleScreen?.background);
  if (project.titleScreen?.studioIntro?.enabled !== false) {
    inspectUrl(
      'titleScreen.studioIntro.videoUrl',
      project.titleScreen?.studioIntro?.videoUrl || DEFAULT_STUDIO_INTRO_VIDEO,
      true
    );
  }
  if (project.titleScreen?.bgmTheme && !project.titleScreen.bgmTheme.startsWith('theme_') && project.titleScreen.bgmTheme !== 'none') {
    inspectUrl('titleScreen.bgmTheme', project.titleScreen.bgmTheme, true);
  }

  (project.scenes || []).forEach((s) => {
    inspectUrl(`scenes[${s.id}].background`, s.background);
    if (s.bgmTheme && !s.bgmTheme.startsWith('theme_') && s.bgmTheme !== 'none') {
      inspectUrl(`scenes[${s.id}].bgmTheme`, s.bgmTheme, true);
    }
    (s.customLayers || []).forEach((layer, idx) => {
      if (layer.enabled !== false) {
        inspectUrl(`scenes[${s.id}].customLayers[${idx}].url`, layer.url);
      }
    });
    (s.charactersOnStage || []).forEach((ch, idx) => {
      if (ch.characterImage) {
        inspectUrl(`scenes[${s.id}].charactersOnStage[${idx}].characterImage`, ch.characterImage, true);
      }
      const entry = charExprMap[ch.characterId] || charExprMap[(ch.name || '').toLowerCase()];
      if (entry) {
        if (entry.avatar) {
          inspectUrl(`characterLibrary[${entry.id}].avatar`, entry.avatar, true);
        }
        Object.entries(entry.expressions || {}).forEach(([exprKey, exprUrl]) => {
          inspectUrl(`characterLibrary[${entry.id}].expressions.${exprKey}`, exprUrl, true);
        });
      }
    });
    (s.dialogues || []).forEach((d, dIdx) => {
      if (d.characterImage) {
        inspectUrl(`scenes[${s.id}].dialogues[${dIdx}].characterImage`, d.characterImage, true);
      }
      if (d.backgroundOverride) {
        inspectUrl(`scenes[${s.id}].dialogues[${dIdx}].backgroundOverride`, d.backgroundOverride, true);
      }
      if (d.bgmOverride && !d.bgmOverride.startsWith('theme_') && d.bgmOverride !== 'none') {
        inspectUrl(`scenes[${s.id}].dialogues[${dIdx}].bgmOverride`, d.bgmOverride, true);
      }
      if (d.customSfxUrl) {
        inspectUrl(`scenes[${s.id}].dialogues[${dIdx}].customSfxUrl`, d.customSfxUrl, true);
      }
      if (d.characterId) {
        const entry = charExprMap[d.characterId];
        if (entry) {
          Object.entries(entry.expressions || {}).forEach(([exprKey, exprUrl]) => {
            inspectUrl(`characterLibrary[${entry.id}].expressions.${exprKey}`, exprUrl, true);
          });
        }
      }
    });
  });

  (project.items || []).forEach((item) => {
    if (item.imageUrl) {
      inspectUrl(`items[${item.id}].imageUrl`, item.imageUrl, true);
    }
  });

  (project.endings || []).forEach((e) => {
    if (e.image) {
      inspectUrl(`endings[${e.id}].image`, e.image, true);
    }
  });

  const externalUrls = Array.from(externalUrlsSet);
  const localAssetsToBundle = Array.from(localAssetsSet);
  const hasMissing = issues.some((i) => i.kind === 'missing_ref');

  return {
    portableOfflineHtml: externalUrls.length === 0 && localAssetsToBundle.length === 0 && !hasMissing,
    portableZipBundle: externalUrls.length === 0 && !hasMissing,
    localAssetsToBundle,
    externalUrls,
    issues,
  };
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    if (typeof FileReader !== 'undefined') {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Falha ao converter blob em Data URI.'));
      reader.readAsDataURL(blob);
      return;
    }
    blob.arrayBuffer().then((buf) => {
      const mime = blob.type || 'application/octet-stream';
      const base64 = Buffer.from(buf).toString('base64');
      resolve(`data:${mime};base64,${base64}`);
    }).catch(reject);
  });
}

/**
 * Materializes all local relative media dependencies (images, custom audio, intro video, and character expressions)
 * as embedded Data URIs for truly self-contained standalone .html distribution.
 */
export async function materializeProjectMediaAsDataUris(
  project: VNProject,
  options?: {
    assetLibrary?: VNAssetLibrary;
    fetcher?: (url: string) => Promise<Response>;
  }
): Promise<{
  project: VNProject;
  characterExpressions: CharacterExpressionsExportMap;
  failedUrls: string[];
  inlinedCount: number;
}> {
  const cloned = JSON.parse(JSON.stringify(project)) as VNProject;
  const charExprMap = extractCharacterExpressionsMap(cloned, options?.assetLibrary);
  const audit = auditProjectPortability(cloned, options?.assetLibrary);
  const doFetch = options?.fetcher || (typeof fetch !== 'undefined' ? fetch : undefined);

  const cache = new Map<string, string>();
  const failedUrls: string[] = [];

  if (doFetch) {
    for (const relPath of audit.localAssetsToBundle) {
      try {
        const res = await doFetch(relPath);
        if (!res.ok) {
          failedUrls.push(relPath);
          continue;
        }
        const blob = await res.blob();
        const dataUri = await blobToDataUrl(blob);
        if (dataUri) {
          cache.set(relPath, dataUri);
        } else {
          failedUrls.push(relPath);
        }
      } catch {
        failedUrls.push(relPath);
      }
    }
  } else {
    failedUrls.push(...audit.localAssetsToBundle);
  }

  const swapUrl = (val?: string): string | undefined => {
    if (!val) return val;
    const resolved = resolveKnownAssetOrPreset(val.trim());
    const normalized = isLocalRelativeAssetPath(resolved)
      ? (resolved.startsWith('/') ? resolved : `/${resolved}`)
      : resolved;
    return cache.get(normalized) || val;
  };

  if (cloned.thumbnail) cloned.thumbnail = swapUrl(cloned.thumbnail) || cloned.thumbnail;
  if (cloned.titleScreen) {
    cloned.titleScreen.background = swapUrl(cloned.titleScreen.background) || cloned.titleScreen.background;
    if (cloned.titleScreen.bgmTheme) {
      cloned.titleScreen.bgmTheme = swapUrl(cloned.titleScreen.bgmTheme) || cloned.titleScreen.bgmTheme;
    }
    if (cloned.titleScreen.studioIntro) {
      const vid = cloned.titleScreen.studioIntro.videoUrl || DEFAULT_STUDIO_INTRO_VIDEO;
      cloned.titleScreen.studioIntro.videoUrl = swapUrl(vid) || vid;
    }
  }

  (cloned.scenes || []).forEach((s) => {
    s.background = swapUrl(s.background) || s.background;
    if (s.bgmTheme) s.bgmTheme = swapUrl(s.bgmTheme) || s.bgmTheme;
    (s.customLayers || []).forEach((l) => {
      l.url = swapUrl(l.url) || l.url;
    });
    (s.charactersOnStage || []).forEach((c) => {
      if (c.characterImage) c.characterImage = swapUrl(c.characterImage);
    });
    (s.dialogues || []).forEach((d) => {
      if (d.characterImage) d.characterImage = swapUrl(d.characterImage);
      if (d.backgroundOverride) d.backgroundOverride = swapUrl(d.backgroundOverride);
      if (d.bgmOverride) d.bgmOverride = swapUrl(d.bgmOverride);
      if (d.customSfxUrl) d.customSfxUrl = swapUrl(d.customSfxUrl);
    });
  });

  (cloned.items || []).forEach((i) => {
    if (i.imageUrl) i.imageUrl = swapUrl(i.imageUrl);
  });
  (cloned.endings || []).forEach((e) => {
    if (e.image) e.image = swapUrl(e.image);
  });

  Object.values(charExprMap).forEach((entry) => {
    entry.avatar = swapUrl(entry.avatar) || entry.avatar;
    Object.keys(entry.expressions).forEach((k) => {
      entry.expressions[k] = swapUrl(entry.expressions[k]) || entry.expressions[k];
    });
  });

  return {
    project: cloned,
    characterExpressions: charExprMap,
    failedUrls,
    inlinedCount: cache.size,
  };
}

/**
 * Sanitizes file names for cross-platform compatibility
 */
export function sanitizeProjectSlug(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '') || 'vn_game';
}

/**
 * Generates the complete, self-contained standalone HTML5 runner for the visual novel.
 * Embeds styling, procedural Web Audio API engine, YouTube Playables SDK hook,
 * weather particles, branching logic, variable conditions, save/load, and endings gallery.
 */
export function generateStandaloneGameHtml(
  project: VNProject,
  targetPlatform: 'generic' | 'youtube' | 'itch' | 'desktop' = 'generic',
  options?: GenerateHtmlOptions
): string {
  // Repair structural nulls safely while NEVER silently rewriting broken choice targets
  const report = validateAndRepairVNProject(project, { repairBrokenChoiceTargets: false });
  const cleanProject = report.fixedProject;
  const projectJson = safeSerializeJsonForHtmlScript(cleanProject);
  const charExpressionsMap =
    options?.characterExpressions ||
    extractCharacterExpressionsMap(cleanProject, options?.assetLibrary);
  const charExpressionsJson = safeSerializeJsonForHtmlScript(charExpressionsMap);
  const presetAssetsJson = safeSerializeJsonForHtmlScript(buildPresetUrlMap());
  const defaultBackgroundFallbackJson = safeSerializeJsonForHtmlScript(ASSET_MANSION);

  const isYouTube = targetPlatform === 'youtube';
  const safeThemeColor = /^#[0-9a-fA-F]{3,8}$/.test(cleanProject.titleScreen?.themeColor || '')
    ? cleanProject.titleScreen!.themeColor
    : '#f59e0b';

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(cleanProject.title)}</title>
  <meta name="description" content="${escapeHtml(cleanProject.description || 'Uma Visual Novel interativa criada com VN Studio.')}">
  <meta name="author" content="${escapeHtml(cleanProject.author || 'VN Studio Creator')}">
  <meta name="theme-color" content="${escapeHtml(safeThemeColor)}">
  <meta property="og:title" content="${escapeHtml(cleanProject.title)}">
  <meta property="og:description" content="${escapeHtml(cleanProject.description || 'Uma Visual Novel interativa')}">
  <meta property="og:type" content="game">
  ${cleanProject.thumbnail ? `<meta property="og:image" content="${escapeHtml(cleanProject.thumbnail)}">` : ''}

  ${isYouTube ? `
  <!-- YouTube Playables SDK Requirement -->
  <script>
    // YouTube Playables SDK Bridge
    window.ytgame = window.ytgame || null;
  </script>
  ` : ''}

  <style>
    /* Reset & Theme Styles */
    *, *::before, *::after {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      -webkit-user-select: none;
      user-select: none;
    }
    html, body {
      width: 100%;
      height: 100vh;
      height: 100dvh;
      overflow: hidden;
      background-color: #020617;
      color: #f8fafc;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    }

    #app-container {
      position: relative;
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      background: radial-gradient(circle at center, #0f172a 0%, #020617 100%);
    }

    /* Stage Canvas Frame */
    #vn-stage {
      position: relative;
      width: 100%;
      height: 100%;
      max-width: 100%;
      max-height: 100%;
      overflow: hidden;
      background: #020617;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.7);
    }

    .aspect-cinema {
      max-width: calc(100dvh * (16 / 9));
      max-height: calc(100vw * (9 / 16));
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 12px;
    }

    /* Background Layer */
    #stage-bg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: center;
      transition: opacity 0.5s ease-in-out, transform 8s ease-out;
      z-index: 1;
    }

    /* Custom & Weather Layers */
    #weather-canvas {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      z-index: 5;
    }
    #custom-layers-container {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      z-index: 4;
    }

    /* Characters Stage (framed above ADV dialogue dock) */
    #characters-stage {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: flex-end;
      justify-content: space-around;
      pointer-events: none;
      z-index: 6;
      padding: 0 4% clamp(135px, 24dvh, 210px) 4%;
    }
    .actor-container {
      position: relative;
      height: 78%;
      max-width: 34%;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-end;
      transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    }
    .actor-img {
      max-height: 100%;
      max-width: 100%;
      object-fit: contain;
      filter: drop-shadow(0 15px 25px rgba(0, 0, 0, 0.85));
      transition: all 0.3s ease;
    }
    .actor-dimmed .actor-img {
      filter: brightness(0.45) drop-shadow(0 10px 15px rgba(0, 0, 0, 0.8));
      transform: scale(0.96);
    }
    .actor-focused .actor-img {
      filter: brightness(1.08) drop-shadow(0 20px 30px rgba(0, 0, 0, 0.95));
      transform: scale(1.02);
    }

    /* Interactive Stage Middle Area (NVL + ADV bottom dock) */
    #stage-middle-region {
      position: relative;
      z-index: 18;
      flex: 1 1 0%;
      min-height: 0;
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      pointer-events: none;
    }

    /* ADV Bottom Dock (anchors choices + dialogue box at bottom, preserving stage above) */
    #adv-bottom-dock {
      width: 100%;
      max-width: 920px;
      margin: 0 auto;
      padding: 0.35rem 1rem 0.65rem 1rem;
      display: flex;
      flex-direction: column;
      gap: 0.55rem;
      pointer-events: none;
    }

    /* PAC Observation Floating Card */
    #pac-observation-box {
      display: none;
      pointer-events: auto;
      background: rgba(15, 23, 42, 0.96);
      border: 2px solid rgba(245, 158, 11, 0.85);
      border-radius: 1rem;
      padding: 1rem 1.25rem;
      box-shadow: 0 20px 45px rgba(0, 0, 0, 0.88);
      backdrop-filter: blur(12px);
      max-height: 45dvh;
      overflow-y: auto;
      flex-direction: column;
      gap: 0.65rem;
    }

    /* Dialogue HUD (Bottom-Anchored ADV) */
    #dialogue-hud {
      position: relative;
      pointer-events: auto;
      z-index: 19;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      cursor: pointer;
    }
    .hud-hidden-footer #inventory-footer {
      display: none !important;
    }
    .hud-collapsed #inventory-footer {
      min-height: 30px;
      padding: 0.25rem 0.75rem;
      justify-content: center;
    }
    .hud-collapsed #inventory-footer .hide-when-collapsed {
      display: none !important;
    }

    /* Point & Click (PAC) Mode Styles */
    .pac-stage {
      cursor: pointer !important;
    }
    #pac-hotspots-container {
      position: absolute;
      inset: 0;
      z-index: 8;
      pointer-events: auto;
    }
    .pac-hotspot {
      position: absolute;
      transform: translate(-50%, -50%);
      border-radius: 9999px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      user-select: none;
    }
    .pac-glow {
      position: absolute;
      inset: 0;
      border-radius: 9999px;
      border: 2px solid #fcd34d;
      background: rgba(251, 191, 36, 0.22);
      box-shadow: 0 0 28px rgba(251, 191, 36, 0.95), inset 0 0 12px rgba(251, 191, 36, 0.6);
      opacity: 0;
      transform: scale(0.75);
      transition: all 0.3s ease-out;
      pointer-events: none;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .pac-hotspot:hover .pac-glow {
      opacity: 1;
      transform: scale(1);
    }
    .pac-pulse-dot {
      width: 10px;
      height: 10px;
      border-radius: 9999px;
      background: #fcd34d;
      box-shadow: 0 0 10px #f59e0b;
      animation: pac-ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;
    }
    .pac-tooltip {
      position: absolute;
      top: -34px;
      left: 50%;
      transform: translateX(-50%);
      background: rgba(2, 6, 23, 0.95);
      border: 1px solid rgba(251, 191, 36, 0.8);
      color: #fde68a;
      padding: 3px 8px;
      border-radius: 6px;
      font-size: 11px;
      font-weight: 600;
      white-space: nowrap;
      box-shadow: 0 10px 25px rgba(0, 0, 0, 0.8);
      pointer-events: none;
      opacity: 0;
      transition: opacity 0.2s ease;
      z-index: 10;
    }
    .pac-hotspot:hover .pac-tooltip {
      opacity: 1;
    }
    @keyframes pac-ping {
      75%, 100% {
        transform: scale(2.2);
        opacity: 0;
      }
    }

    /* Hard Mode Visual Aids Suppression */
    body.difficulty-hard .pac-glow,
    body.difficulty-hard .pac-tooltip,
    #app-container.difficulty-hard .pac-glow,
    #app-container.difficulty-hard .pac-tooltip {
      display: none !important;
      opacity: 0 !important;
      visibility: hidden !important;
      pointer-events: none !important;
    }
    body.difficulty-hard .choice-badge,
    #app-container.difficulty-hard .choice-badge {
      display: none !important;
    }

    /* Difficulty Mode Selector Menu Widget */
    .difficulty-selector {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      margin-bottom: 0.85rem;
      width: 100%;
      max-width: 320px;
      background: rgba(15, 23, 42, 0.85);
      border: 1px solid rgba(255, 255, 255, 0.15);
      border-radius: 0.85rem;
      padding: 0.65rem 0.85rem;
      backdrop-filter: blur(8px);
    }
    .difficulty-buttons {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.4rem;
    }
    .btn-diff {
      padding: 0.45rem 0.6rem;
      border-radius: 0.5rem;
      font-size: 0.8rem;
      font-weight: 700;
      border: 1px solid rgba(255, 255, 255, 0.12);
      background: rgba(2, 6, 23, 0.6);
      color: #94a3b8;
      cursor: pointer;
      transition: all 0.2s ease;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.35rem;
    }
    .btn-diff.active-easy {
      background: #059669;
      color: #ffffff;
      border-color: #10b981;
      box-shadow: 0 4px 12px rgba(16, 185, 129, 0.3);
    }
    .btn-diff.active-hard {
      background: #e11d48;
      color: #ffffff;
      border-color: #f43f5e;
      box-shadow: 0 4px 12px rgba(244, 63, 94, 0.3);
    }

    /* Inventory & Variables Footer HUD (globally accessible across all modes & scenes) */
    #inventory-footer {
      position: relative;
      flex-shrink: 0;
      width: 100%;
      min-height: 44px;
      z-index: 30;
      background: rgba(2, 6, 23, 0.96);
      border-top: 1px solid rgba(255, 255, 255, 0.14);
      backdrop-filter: blur(12px);
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      padding: 0.35rem 0.9rem;
      gap: 0.5rem;
      font-size: 0.75rem;
      transition: all 0.2s ease;
    }
    .footer-left {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.4rem;
      min-width: 0;
    }
    .attr-chip {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      padding: 0.2rem 0.55rem;
      border-radius: 9999px;
      background: rgba(15, 23, 42, 0.9);
      border: 1px solid rgba(255, 255, 255, 0.15);
      color: #cbd5e1;
      font-weight: 600;
      font-size: 0.7rem;
      white-space: nowrap;
    }
    .attr-chip-val {
      color: #f59e0b;
      font-family: monospace;
      font-weight: 700;
    }
    .footer-right {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.4rem;
      margin-left: auto;
      min-width: 0;
    }
    .inv-slot {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      padding: 0.25rem 0.6rem;
      background: rgba(30, 41, 59, 0.85);
      border: 1px solid rgba(245, 158, 11, 0.45);
      border-radius: 0.5rem;
      color: #f8fafc;
      font-size: 0.7rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.2s;
      white-space: nowrap;
    }
    .inv-slot:hover {
      background: rgba(245, 158, 11, 0.25);
      border-color: #f59e0b;
    }
    .inv-empty-msg {
      color: #64748b;
      font-size: 0.7rem;
      font-style: italic;
    }
    #floating-toast {
      position: absolute;
      top: 3.5rem;
      left: 50%;
      transform: translateX(-50%);
      z-index: 75;
      background: rgba(15, 23, 42, 0.95);
      border: 1px solid #f59e0b;
      color: #fbbf24;
      padding: 0.5rem 1.1rem;
      border-radius: 9999px;
      font-size: 0.78rem;
      font-weight: 700;
      max-width: 90%;
      text-align: center;
      box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.8);
      backdrop-filter: blur(10px);
      pointer-events: none;
      display: none;
      transition: opacity 0.3s;
    }
    .dialogue-box-card {
      background: rgba(15, 23, 42, 0.88);
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 1rem;
      padding: 0.95rem 1.15rem;
      box-shadow: 0 12px 30px -5px rgba(0, 0, 0, 0.75);
      backdrop-filter: blur(10px);
      display: flex;
      gap: 1rem;
      align-items: flex-start;
    }
    .avatar-wrapper {
      width: 64px;
      height: 64px;
      border-radius: 0.75rem;
      overflow: hidden;
      border: 2px solid ${cleanProject.titleScreen?.themeColor || '#f59e0b'};
      flex-shrink: 0;
      background: #0f172a;
    }
    .avatar-wrapper img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .text-content-wrapper {
      flex: 1;
      min-width: 0;
    }
    .speaker-badge {
      display: inline-block;
      font-size: 0.8rem;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      color: ${cleanProject.titleScreen?.themeColor || '#f59e0b'};
      margin-bottom: 0.3rem;
    }
    .dialogue-text {
      font-size: clamp(0.92rem, 2.2vw, 1.05rem);
      line-height: 1.55;
      color: #f1f5f9;
      font-weight: 400;
      min-height: 2.8rem;
      max-height: 20dvh;
      overflow-y: auto;
      word-break: break-word;
    }

    /* HUD Top Controls */
    #hud-top-bar {
      position: relative;
      flex-shrink: 0;
      padding: 0.6rem 0.85rem;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.4rem;
      z-index: 25;
      background: linear-gradient(to bottom, rgba(2, 6, 23, 0.92), rgba(2, 6, 23, 0.35), transparent);
      pointer-events: none;
    }
    .hud-btn-group {
      display: flex;
      flex-wrap: wrap;
      gap: 0.35rem;
      align-items: center;
      pointer-events: auto;
    }
    .btn-icon {
      background: rgba(15, 23, 42, 0.82);
      border: 1px solid rgba(255, 255, 255, 0.16);
      color: #e2e8f0;
      padding: 0.35rem 0.65rem;
      border-radius: 0.5rem;
      font-size: 0.72rem;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      transition: all 0.2s;
      white-space: nowrap;
    }
    .btn-icon:hover:not(:disabled) {
      background: rgba(30, 41, 59, 0.95);
      color: #fff;
      border-color: ${cleanProject.titleScreen?.themeColor || '#f59e0b'};
    }
    .btn-icon:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }

    /* Branching Choices Container (Bottom-Docked in ADV, preserving stage above) */
    #choices-container {
      width: 100%;
      pointer-events: auto;
      z-index: 20;
      display: flex;
      flex-direction: column;
      align-items: stretch;
      gap: 0.5rem;
      max-height: 36dvh;
      overflow-y: auto;
      padding: 0.15rem 0.2rem;
    }
    .choice-btn {
      width: 100%;
      padding: 0.85rem 1.15rem;
      background: rgba(15, 23, 42, 0.92);
      border: 1px solid rgba(245, 158, 11, 0.42);
      color: #ffffff;
      font-size: clamp(0.86rem, 2vw, 0.98rem);
      font-weight: 600;
      border-radius: 0.8rem;
      cursor: pointer;
      transition: all 0.2s ease;
      box-shadow: 0 4px 15px rgba(0, 0, 0, 0.5);
      backdrop-filter: blur(8px);
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem 0.85rem;
      text-align: left;
    }
    .choice-btn:hover:not(:disabled) {
      background: rgba(30, 41, 59, 0.96);
      border-color: #f59e0b;
      transform: translateY(-1px);
      box-shadow: 0 8px 25px rgba(245, 158, 11, 0.22);
    }
    .choice-btn:disabled {
      opacity: 0.62;
      cursor: not-allowed;
      border-color: rgba(255, 255, 255, 0.12);
      background: rgba(2, 6, 23, 0.82);
      transform: none;
    }
    .choice-badge {
      font-size: 0.72rem;
      padding: 0.18rem 0.45rem;
      background: rgba(245, 158, 11, 0.18);
      border-radius: 0.35rem;
      color: #fbbf24;
      font-weight: 700;
    }

    /* Title Screen Overlay */
    #title-screen {
      position: absolute;
      inset: 0;
      z-index: 50;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      padding: 1.5rem;
      overflow-y: auto;
      gap: 1rem;
      background-size: cover;
      background-position: center;
    }
    #title-screen::before {
      content: '';
      position: absolute;
      inset: 0;
      background: radial-gradient(circle at center, rgba(2, 6, 23, 0.4) 0%, rgba(2, 6, 23, 0.85) 100%);
      z-index: 1;
    }
    .title-content {
      position: relative;
      z-index: 2;
      text-align: center;
      margin-top: 5vh;
    }
    .title-header {
      font-size: clamp(2rem, 5vw, 4rem);
      font-weight: 900;
      color: #ffffff;
      text-shadow: 0 4px 20px rgba(0, 0, 0, 0.9);
      letter-spacing: -0.02em;
    }
    .title-sub {
      font-size: clamp(0.9rem, 2vw, 1.25rem);
      color: #cbd5e1;
      margin-top: 0.5rem;
      text-shadow: 0 2px 10px rgba(0, 0, 0, 0.9);
      max-width: 600px;
    }
    .title-menu {
      position: relative;
      z-index: 2;
      display: flex;
      flex-direction: column;
      gap: 0.85rem;
      width: 100%;
      max-width: 320px;
      margin-bottom: 5vh;
    }
    .title-btn {
      padding: 1rem 1.5rem;
      background: rgba(15, 23, 42, 0.85);
      border: 1px solid rgba(255, 255, 255, 0.2);
      color: #fff;
      font-size: 1rem;
      font-weight: 700;
      border-radius: 0.75rem;
      cursor: pointer;
      backdrop-filter: blur(10px);
      transition: all 0.2s ease;
      box-shadow: 0 10px 20px -5px rgba(0, 0, 0, 0.6);
      text-align: center;
    }
    .title-btn-primary {
      background: ${cleanProject.titleScreen?.themeColor || '#f59e0b'};
      color: #020617;
      border: none;
    }
    .title-btn:hover {
      transform: translateY(-2px);
      box-shadow: 0 15px 30px -5px rgba(0, 0, 0, 0.8);
      filter: brightness(1.1);
    }

    /* Studio Presentation Splash Screen (a-brain GAMES) */
    #studio-intro {
      position: absolute;
      inset: 0;
      z-index: 120;
      background: #000;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      transition: opacity 0.6s ease;
    }
    #studio-intro-video {
      width: 100%;
      height: 100%;
      object-fit: contain;
      background: #000;
    }
    #studio-intro-fallback {
      position: absolute;
      inset: 0;
      display: none;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      background: radial-gradient(circle at center, #082f49 0%, #020617 80%);
      text-align: center;
      padding: 1.5rem;
    }
    .studio-emblem-wrap {
      width: 110px;
      height: 110px;
      border-radius: 1.25rem;
      background: rgba(15, 23, 42, 0.9);
      border: 1.5px solid rgba(56, 189, 248, 0.5);
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 0 60px rgba(6, 182, 212, 0.4);
      margin-bottom: 1.5rem;
      animation: pulse-emblem 2s infinite ease-in-out;
    }
    @keyframes pulse-emblem {
      0%, 100% { transform: scale(1); box-shadow: 0 0 45px rgba(6, 182, 212, 0.35); }
      50% { transform: scale(1.05); box-shadow: 0 0 75px rgba(245, 158, 11, 0.5); }
    }
    .studio-brand-title {
      display: flex;
      align-items: baseline;
      justify-content: center;
      gap: 0.5rem;
      font-weight: 900;
    }
    .brand-abrain {
      color: #38bdf8;
      font-size: clamp(2.2rem, 6vw, 3.8rem);
      letter-spacing: -0.04em;
      text-shadow: 0 0 30px rgba(56, 189, 248, 0.8);
    }
    .brand-games {
      color: #f59e0b;
      font-size: clamp(1.8rem, 5vw, 3rem);
      letter-spacing: 0.22em;
      text-shadow: 0 0 30px rgba(245, 158, 11, 0.8);
      margin-left: 0.4rem;
    }
    .studio-sub-badge {
      margin-top: 0.75rem;
      font-family: monospace;
      font-size: 0.8rem;
      letter-spacing: 0.35em;
      text-transform: uppercase;
      color: #94a3b8;
      font-weight: 700;
    }
    .studio-skip-btn {
      position: absolute;
      bottom: 2rem;
      right: 2rem;
      z-index: 130;
      padding: 0.6rem 1.25rem;
      background: rgba(15, 23, 42, 0.88);
      border: 1px solid rgba(255, 255, 255, 0.2);
      border-radius: 0.75rem;
      color: #cbd5e1;
      font-size: 0.8rem;
      font-weight: 600;
      cursor: pointer;
      backdrop-filter: blur(8px);
      transition: all 0.2s ease;
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .studio-skip-btn:hover {
      background: rgba(30, 41, 59, 0.95);
      color: #fff;
      border-color: #f59e0b;
    }
    .studio-progress-bar {
      position: absolute;
      bottom: 0;
      left: 0;
      height: 4px;
      width: 0%;
      background: linear-gradient(to right, #06b6d4, #f59e0b);
      transition: width 0.05s linear;
    }

    /* Modal dialogs */
    .modal-overlay {
      position: absolute;
      inset: 0;
      z-index: 60;
      background: rgba(2, 6, 23, 0.88);
      backdrop-filter: blur(12px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0.85rem;
    }
    .modal-card {
      width: 100%;
      max-width: 580px;
      max-height: 88dvh;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      background: #0f172a;
      border: 1px solid rgba(255, 255, 255, 0.15);
      border-radius: 1.25rem;
      padding: 1.25rem;
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.9);
      position: relative;
    }
    .modal-scroll-body {
      flex: 1 1 auto;
      min-height: 0;
      overflow-y: auto;
      padding-right: 0.2rem;
    }
    .modal-title {
      font-size: 1.1rem;
      font-weight: 700;
      margin-bottom: 0.85rem;
      color: #fff;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-shrink: 0;
    }
    .modal-close {
      cursor: pointer;
      background: transparent;
      border: none;
      color: #94a3b8;
      font-size: 1.25rem;
    }

    /* Ending Screen */
    #ending-screen {
      position: absolute;
      inset: 0;
      z-index: 45;
      background: radial-gradient(circle at center, #0f172a 0%, #020617 100%);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 1.5rem;
      overflow-y: auto;
      text-align: center;
    }
    .ending-badge {
      display: inline-block;
      padding: 0.35rem 0.85rem;
      border-radius: 2rem;
      font-size: 0.85rem;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      margin-bottom: 1rem;
      background: rgba(245, 158, 11, 0.2);
      color: #f59e0b;
      border: 1px solid rgba(245, 158, 11, 0.4);
    }
    .ending-title {
      font-size: clamp(1.5rem, 4vw, 2.25rem);
      font-weight: 900;
      color: #fff;
      margin-bottom: 0.75rem;
    }
    .ending-desc {
      font-size: clamp(0.95rem, 2.2vw, 1.05rem);
      color: #cbd5e1;
      max-width: 580px;
      line-height: 1.6;
      margin-bottom: 1.25rem;
    }

    /* Audio unlock banner for iframes */
    #audio-unlock-banner {
      position: absolute;
      top: 1rem;
      left: 50%;
      transform: translateX(-50%);
      z-index: 100;
      background: #f59e0b;
      color: #020617;
      padding: 0.5rem 1rem;
      border-radius: 2rem;
      font-size: 0.8rem;
      font-weight: 700;
      cursor: pointer;
      box-shadow: 0 4px 15px rgba(245, 158, 11, 0.4);
      display: none;
    }

    /* Scene Transitions */
    @keyframes vnFade { from { opacity: 0; } to { opacity: 1; } }
    @keyframes vnDissolve { 0% { opacity: 0; filter: blur(6px); } 100% { opacity: 1; filter: blur(0); } }
    @keyframes vnSlideLeft { from { opacity: 0; transform: translateX(40px); } to { opacity: 1; transform: translateX(0); } }
    @keyframes vnSlideRight { from { opacity: 0; transform: translateX(-40px); } to { opacity: 1; transform: translateX(0); } }
    @keyframes vnZoom { from { opacity: 0; transform: scale(1.07); } to { opacity: 1; transform: scale(1); } }
    .trans-fade { animation: vnFade 0.5s ease-out; }
    .trans-dissolve { animation: vnDissolve 0.6s ease-out; }
    .trans-slide-left { animation: vnSlideLeft 0.45s ease-out; }
    .trans-slide-right { animation: vnSlideRight 0.45s ease-out; }
    .trans-zoom { animation: vnZoom 0.5s ease-out; }

    /* UI Style Presets */
    .ui-classic .dialogue-box-card {
      background: rgba(12, 10, 9, 0.94);
      border: 2px solid rgba(245, 158, 11, 0.7);
      border-radius: 0.5rem;
      font-family: Georgia, serif;
    }
    .ui-cyber .dialogue-box-card {
      background: rgba(2, 6, 23, 0.92);
      border: 1px solid rgba(34, 211, 238, 0.6);
      border-radius: 0.15rem;
      box-shadow: 0 0 28px rgba(34, 211, 238, 0.2);
    }
    .ui-cyber .speaker-badge { color: #22d3ee; }
    .ui-minimal .dialogue-box-card {
      background: linear-gradient(to top, rgba(0, 0, 0, 0.95), rgba(0, 0, 0, 0.5));
      border: none;
      border-top: 1px solid rgba(255, 255, 255, 0.2);
      border-radius: 0;
    }

    /* NVL Full-Screen Literary Mode */
    #nvl-overlay {
      flex: 1 1 0%;
      min-height: 0;
      margin: 0.35rem 6%;
      pointer-events: auto;
      z-index: 18;
      background: rgba(2, 6, 23, 0.86);
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 1rem;
      padding: 1.25rem 1.5rem;
      overflow-y: auto;
      backdrop-filter: blur(10px);
      display: none;
      flex-direction: column;
      gap: 0.9rem;
      cursor: pointer;
    }
    .nvl-line { font-size: clamp(0.95rem, 2.2vw, 1.05rem); line-height: 1.65; color: #f1f5f9; }
    .nvl-line-past { opacity: 0.62; }
    .nvl-speaker { color: #f59e0b; font-weight: 700; text-transform: uppercase; font-size: 0.8rem; margin-right: 0.5rem; }

    @media (max-width: 640px) {
      #characters-stage { padding: 0 2% clamp(118px, 22dvh, 175px) 2%; }
      #adv-bottom-dock { padding: 0.25rem 0.6rem 0.5rem 0.6rem; }
      #nvl-overlay { margin: 0.25rem 3%; padding: 0.9rem 1rem; }
      .dialogue-box-card { padding: 0.75rem 0.9rem; gap: 0.75rem; }
      .avatar-wrapper { width: 48px; height: 48px; }
    }
  </style>
</head>
<body>
  <div id="app-container">
    <div id="audio-unlock-banner" onclick="unlockAudio()">Clique para Ativar Áudio</div>
    <div id="floating-toast"></div>

    <div id="vn-stage" class="aspect-cinema ui-${cleanProject.titleScreen?.uiStyle || 'glass'}">
      <!-- Background Image -->
      <img id="stage-bg" src="" alt="Cenário">

      <!-- Custom Alpha Layers Container -->
      <div id="custom-layers-container"></div>

      <!-- Weather Particles Canvas -->
      <canvas id="weather-canvas"></canvas>

      <!-- Characters on Stage -->
      <div id="characters-stage"></div>

      <!-- Point & Click Interactive Hotspots Layer -->
      <div id="pac-hotspots-container"></div>

      <!-- Top Controls HUD -->
      <div id="hud-top-bar">
        <div class="hud-btn-group">
          <button class="btn-icon" onclick="openMenuModal()">Menu</button>
          <button class="btn-icon" id="btn-rollback" onclick="rollbackStep()" title="Voltar Fala (←)" disabled>↩ Voltar</button>
          <button class="btn-icon" onclick="openBacklogModal()">Histórico</button>
          <button class="btn-icon" onclick="toggleAttributesModal()">Atributos</button>
          <span id="hud-difficulty-badge" style="font-size: 0.72rem; font-weight: 700; padding: 0.35rem 0.6rem; border-radius: 0.5rem; background: rgba(2, 6, 23, 0.85); border: 1px solid rgba(16, 185, 129, 0.4); color: #6ee7b7; display: inline-flex; align-items: center; gap: 0.35rem; pointer-events: auto;">
            🟢 Fácil
          </span>
        </div>
        <div class="hud-btn-group">
          <button class="btn-icon" id="btn-auto" onclick="toggleAutoPlay()">Auto: OFF</button>
          <button class="btn-icon" id="btn-aspect" onclick="toggleAspect()">Tela</button>
          <button class="btn-icon" id="btn-audio" onclick="toggleMute()">Som: ON</button>
          <button class="btn-icon" onclick="toggleFullscreen()">Tela Cheia</button>
        </div>
      </div>

      <!-- Middle Stage Container (NVL Reader + Bottom-Docked ADV Choices & Dialogue) -->
      <div id="stage-middle-region">
        <!-- NVL Mode Literary Reader Overlay -->
        <div id="nvl-overlay" onclick="handleDialogueClick()"></div>

        <!-- Bottom-Docked ADV Container -->
        <div id="adv-bottom-dock">
          <!-- Point & Click Observation Speech Card -->
          <div id="pac-observation-box"></div>

          <!-- Branching Choices (Bottom-Docked above Dialogue Box) -->
          <div id="choices-container" style="display: none;"></div>

          <!-- Dialogue HUD -->
          <div id="dialogue-hud" onclick="handleDialogueClick()">
            <div class="dialogue-box-card">
              <div class="avatar-wrapper" id="speaker-avatar-wrap">
                <img id="speaker-avatar-img" src="" alt="Avatar">
              </div>
              <div class="text-content-wrapper">
                <div class="speaker-badge" id="speaker-name">Narrador</div>
                <div class="dialogue-text" id="dialogue-content"></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Interactive Inventory & Attributes Footer HUD (Always accessible globally) -->
      <div id="inventory-footer">
        <div class="footer-left">
          <button class="btn-icon" style="padding: 0.2rem 0.5rem; font-size: 0.7rem;" onclick="toggleAttributesModal()" title="Ver todos os atributos">
            📊 <span class="hide-when-collapsed">Atributos</span>
          </button>
          <div id="pinned-attributes-list" class="hide-when-collapsed" style="display: flex; flex-wrap: wrap; gap: 0.35rem; align-items: center;"></div>
        </div>

        <div class="footer-right">
          <div id="inventory-items-list" class="hide-when-collapsed" style="display: flex; flex-wrap: wrap; gap: 0.35rem; align-items: center;"></div>
          <button class="btn-icon" style="padding: 0.2rem 0.5rem; font-size: 0.7rem;" onclick="openBackpackModal()" title="Abrir Mochila">
            🎒 <span id="backpack-count-badge" style="color: #f59e0b; font-weight: bold;">0</span>
          </button>
          <button class="btn-icon" id="btn-toggle-footer" style="padding: 0.2rem 0.45rem; font-size: 0.65rem;" onclick="toggleFooterCollapse()" title="Recolher / Expandir Footer">
            ▼
          </button>
        </div>
      </div>

      <!-- Ending Screen -->
      <div id="ending-screen" style="display: none;">
        <span class="ending-badge" id="ending-badge-type">Final Concluído</span>
        <h2 class="ending-title" id="ending-title-text">Fim da História</h2>
        <p class="ending-desc" id="ending-desc-text"></p>
        <div id="ending-attributes-summary" style="display: none; width: 100%; max-width: 400px; background: rgba(15, 23, 42, 0.85); border: 1px solid rgba(255,255,255,0.12); border-radius: 0.85rem; padding: 1rem; margin-bottom: 1.25rem; text-align: left;"></div>
        <button class="title-btn title-btn-primary" onclick="returnToTitleScreen()">Voltar à Tela Inicial</button>
      </div>

      <!-- Title Screen -->
      <div id="title-screen">
        <div class="title-content">
          <h1 class="title-header">${escapeHtml(cleanProject.titleScreen?.title || cleanProject.title)}</h1>
          <p class="title-sub">${escapeHtml(cleanProject.titleScreen?.subtitle || cleanProject.description)}</p>
        </div>
        <div class="title-menu">
          ${cleanProject.titleScreen?.showDifficultySelector !== false ? `
          <div class="difficulty-selector">
            <div style="display: flex; justify-content: space-between; font-size: 0.75rem; color: #cbd5e1; font-weight: 600;">
              <span>Dificuldade do Jogo</span>
              <span id="label-difficulty-current">${cleanProject.titleScreen?.defaultDifficulty === 'hard' ? '🔴 Difícil' : '🟢 Fácil'}</span>
            </div>
            <div class="difficulty-buttons">
              <button type="button" class="btn-diff ${cleanProject.titleScreen?.defaultDifficulty === 'hard' ? '' : 'active-easy'}" id="btn-diff-easy" onclick="setGameDifficulty('easy')">
                <span>🟢 Fácil</span>
              </button>
              <button type="button" class="btn-diff ${cleanProject.titleScreen?.defaultDifficulty === 'hard' ? 'active-hard' : ''}" id="btn-diff-hard" onclick="setGameDifficulty('hard')">
                <span>🔴 Difícil</span>
              </button>
            </div>
            <p id="label-diff-desc" style="margin: 0; font-size: 0.68rem; color: #94a3b8; line-height: 1.3;">
              ${cleanProject.titleScreen?.defaultDifficulty === 'hard'
                ? 'Modo Difícil: Círculos brilhantes do Point & Click e avisos de atributos ocultados.'
                : 'Modo Fácil: Pistas visuais com círculos brilhantes e previsão de atributos ativadas.'}
            </p>
          </div>
          ` : ''}
          <button class="title-btn title-btn-primary" onclick="startGame()">
            ${escapeHtml(cleanProject.titleScreen?.startButtonText || 'Novo Jogo')}
          </button>
          <button class="title-btn" id="btn-continue" onclick="openSavesModal('load')">
            ${escapeHtml(cleanProject.titleScreen?.continueButtonText || 'Continuar Jogo')}
          </button>
          <button class="title-btn" onclick="openEndingsModal()">Galeria de Finais</button>
          <button class="title-btn" onclick="openSettingsModal()">Configurações</button>
          <button class="title-btn" style="font-size: 0.8rem; padding: 0.7rem; background: rgba(8, 47, 73, 0.8); border-color: rgba(56, 189, 248, 0.4); color: #38bdf8;" onclick="replayStudioIntro()">
            📺 Apresentação do Estúdio
          </button>
        </div>
      </div>

      <!-- Studio Presentation Splash Screen (a-brain GAMES) -->
      <div id="studio-intro">
        <video id="studio-intro-video" playsinline></video>
        <div id="studio-intro-fallback">
          <div class="studio-emblem-wrap">
            <svg viewBox="0 0 100 100" style="width: 68px; height: 68px;" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M 50 20 C 35 20, 22 30, 22 45 C 22 55, 27 63, 33 68 C 30 73, 32 82, 40 82 C 45 82, 48 78, 50 75" stroke="#38bdf8" />
              <path d="M 32 36 C 40 38, 42 48, 38 54 C 36 57, 44 64, 46 60" stroke="#38bdf8" stroke-width="2.5" />
              <path d="M 50 20 C 65 20, 78 30, 78 45 C 78 55, 73 63, 67 68 C 70 73, 68 82, 60 82 C 55 82, 52 78, 50 75" stroke="#f59e0b" />
              <path d="M 68 36 C 60 38, 58 48, 62 54 C 64 57, 56 64, 54 60" stroke="#f59e0b" stroke-width="2.5" />
              <circle cx="50" cy="20" r="3" fill="#38bdf8" />
              <circle cx="50" cy="75" r="3" fill="#f59e0b" />
            </svg>
          </div>
          <div class="studio-brand-title">
            <span class="brand-abrain">a-brain</span>
            <span class="brand-games">GAMES</span>
          </div>
          <div class="studio-sub-badge">Studio Presentation</div>
          <div class="studio-progress-bar" id="studio-progress"></div>
        </div>
        <button class="studio-skip-btn" id="studio-skip-btn" onclick="finishStudioIntro()">
          <span>Pular Apresentação</span> ⏩
        </button>
      </div>
    </div>
  </div>

  <!-- Saves / Loads Modal -->
  <div id="modal-saves" class="modal-overlay" style="display: none;">
    <div class="modal-card">
      <div class="modal-title">
        <span id="saves-modal-title">Salvar / Carregar Progresso</span>
        <button class="modal-close" onclick="closeModal('modal-saves')">&times;</button>
      </div>
      <div id="save-slots-list" class="modal-scroll-body" style="display: flex; flex-direction: column; gap: 0.75rem;"></div>
    </div>
  </div>

  <!-- Endings Gallery Modal -->
  <div id="modal-endings" class="modal-overlay" style="display: none;">
    <div class="modal-card">
      <div class="modal-title">
        <span>Galeria de Finais & CGs</span>
        <button class="modal-close" onclick="closeModal('modal-endings')">&times;</button>
      </div>
      <div id="endings-grid" class="modal-scroll-body" style="display: flex; flex-direction: column; gap: 0.75rem;"></div>
      <div style="margin-top: 1rem; padding-top: 0.75rem; border-top: 1px solid rgba(255,255,255,0.1); display: flex; justify-content: space-between; align-items: center; flex-shrink: 0;">
        <button class="btn-icon" id="btn-clear-gallery" style="color: #fda4af; border-color: rgba(244, 63, 94, 0.35);" onclick="clearGalleryConfirm()">Limpar Galeria</button>
        <button class="btn-icon" onclick="closeModal('modal-endings')">Fechar</button>
      </div>
    </div>
  </div>

  <!-- Backlog History Modal -->
  <div id="modal-backlog" class="modal-overlay" style="display: none;">
    <div class="modal-card" style="max-height: 85dvh;">
      <div class="modal-title">
        <span>Histórico de Falas (Backlog)</span>
        <button class="modal-close" onclick="closeModal('modal-backlog')">&times;</button>
      </div>
      <div id="backlog-content" class="modal-scroll-body" style="display: flex; flex-direction: column; gap: 0.85rem; font-size: 0.9rem; line-height: 1.5; color: #cbd5e1;"></div>
    </div>
  </div>

  <!-- Attributes / Variables Modal (Scrollable + strictly visibleToPlayer) -->
  <div id="modal-attributes" class="modal-overlay" style="display: none;">
    <div class="modal-card">
      <div class="modal-title">
        <span>Atributos & Afinidades</span>
        <button class="modal-close" onclick="closeModal('modal-attributes')">&times;</button>
      </div>
      <div id="attributes-list" class="modal-scroll-body" style="display: flex; flex-direction: column; gap: 0.75rem;"></div>
    </div>
  </div>

  <!-- Settings Modal -->
  <div id="modal-settings" class="modal-overlay" style="display: none;">
    <div class="modal-card">
      <div class="modal-title">
        <span>Configurações</span>
        <button class="modal-close" onclick="closeModal('modal-settings')">&times;</button>
      </div>
      <div class="modal-scroll-body" style="display: flex; flex-direction: column; gap: 1.25rem;">
        <div>
          <label style="display: block; font-size: 0.85rem; color: #94a3b8; margin-bottom: 0.35rem;">Velocidade do Texto:</label>
          <input type="range" id="setting-text-speed" min="10" max="60" value="${cleanProject.settings?.textSpeed || 25}" onchange="updateSettings()" style="width: 100%;">
        </div>
        <div>
          <label style="display: block; font-size: 0.85rem; color: #94a3b8; margin-bottom: 0.35rem;">Volume da Música (BGM):</label>
          <input type="range" id="setting-bgm-volume" min="0" max="100" value="${(cleanProject.settings?.bgmVolume || 0.4) * 100}" onchange="updateSettings()" style="width: 100%;">
        </div>
        <div>
          <label style="display: block; font-size: 0.85rem; color: #94a3b8; margin-bottom: 0.35rem;">Volume dos Efeitos Sonoros (SFX):</label>
          <input type="range" id="setting-sfx-volume" min="0" max="100" value="${(cleanProject.settings?.sfxVolume || 0.5) * 100}" onchange="updateSettings()" style="width: 100%;">
        </div>
        <div style="border-top: 1px solid rgba(255,255,255,0.1); padding-top: 0.85rem;">
          <label style="display: block; font-size: 0.85rem; color: #94a3b8; margin-bottom: 0.5rem;">Dificuldade da Campanha:</label>
          <div class="difficulty-buttons">
            <button type="button" class="btn-diff ${cleanProject.titleScreen?.defaultDifficulty === 'hard' ? '' : 'active-easy'}" id="setting-diff-easy" onclick="setGameDifficulty('easy')">
              <span>🟢 Fácil</span>
            </button>
            <button type="button" class="btn-diff ${cleanProject.titleScreen?.defaultDifficulty === 'hard' ? 'active-hard' : ''}" id="setting-diff-hard" onclick="setGameDifficulty('hard')">
              <span>🔴 Difícil</span>
            </button>
          </div>
          <p style="margin-top: 0.4rem; font-size: 0.7rem; color: #64748b; line-height: 1.3;">
            No modo difícil, pistas visuais (círculos brilhantes do PAC) e prévias de atributos são ocultadas.
          </p>
        </div>
      </div>
    </div>
  </div>

  <!-- Item Inspect Modal -->
  <div id="modal-item-inspect" class="modal-overlay" style="display: none;">
    <div class="modal-card" style="max-width: 440px;">
      <div class="modal-title">
        <span id="inspect-item-name">Detalhes do Item</span>
        <button class="modal-close" onclick="closeModal('modal-item-inspect')">&times;</button>
      </div>
      <div class="modal-scroll-body">
        <div style="text-align: center; margin-bottom: 1rem;">
          <div id="inspect-item-icon" style="font-size: 2.5rem; margin-bottom: 0.5rem;">📦</div>
          <span id="inspect-item-category" class="ending-badge" style="font-size: 0.7rem; margin-bottom: 0.5rem;">Item</span>
          <p id="inspect-item-desc" style="color: #cbd5e1; font-size: 0.9rem; line-height: 1.5; margin-top: 0.5rem;"></p>
        </div>
        <div id="inspect-item-effects" style="background: #1e293b; padding: 0.75rem; border-radius: 0.5rem; font-size: 0.8rem; margin-bottom: 1rem; display: none;"></div>
      </div>
      <div style="display: flex; flex-wrap: wrap; gap: 0.5rem; justify-content: flex-end; margin-top: 0.75rem; flex-shrink: 0;">
        <button class="btn-icon" onclick="closeModal('modal-item-inspect')">Fechar</button>
        <button id="btn-combine-item" class="btn-icon" style="color: #fbbf24; border-color: rgba(245, 158, 11, 0.4);" onclick="startCombineFromInspect()">🔗 Combinar com...</button>
        <button id="btn-use-item" class="title-btn title-btn-primary" style="padding: 0.45rem 0.95rem; font-size: 0.82rem;" onclick="useSelectedItem()">Usar Item</button>
      </div>
    </div>
  </div>

  <!-- Full Backpack Modal -->
  <div id="modal-backpack" class="modal-overlay" style="display: none;">
    <div class="modal-card">
      <div class="modal-title">
        <span id="backpack-modal-title">Mochila & Inventário</span>
        <button class="modal-close" onclick="closeBackpackModal()">&times;</button>
      </div>
      <div id="backpack-combine-banner" style="display: none; padding: 0.6rem 0.85rem; margin-bottom: 0.75rem; border-radius: 0.65rem; background: rgba(245, 158, 11, 0.14); border: 1px solid rgba(245, 158, 11, 0.45); color: #fde68a; font-size: 0.78rem; justify-content: space-between; align-items: center; gap: 0.5rem; flex-shrink: 0;">
        <span id="backpack-combine-label">Selecione outro item para combinar</span>
        <button class="btn-icon" onclick="cancelBackpackCombine()">Cancelar</button>
      </div>
      <div id="backpack-grid" class="modal-scroll-body" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 0.75rem; align-content: start;"></div>
    </div>
  </div>

  <script>
    // Embedded Game Database & Asset Maps (Safely serialized against script/HTML injection)
    const PROJECT = ${projectJson};
    const CHAR_ASSETS = ${charExpressionsJson};
    const PRESET_ASSET_URLS = ${presetAssetsJson};
    const DEFAULT_BG_FALLBACK = ${defaultBackgroundFallbackJson};

    // Global Runtime State
    let currentSceneId = PROJECT.initialSceneId || (PROJECT.scenes[0] && PROJECT.scenes[0].id) || '';
    let dialogueIndex = 0;
    let variables = {};
    let inventory = [];
    let selectedInspectItemId = null;
    let combiningSourceItemId = null;
    let isChoicesOpen = false;
    let isFooterCollapsed = false;
    let dialogueHistory = [];
    let rollbackStack = [];
    let skipDialogueSideEffects = false;
    let currentPlayingBgm = null;
    let currentNvlFullText = '';
    let isTyping = false;
    let typeTimer = null;
    let autoPlay = false;
    let autoTimer = null;
    let isMuted = false;
    let bgmVolume = PROJECT.settings?.bgmVolume ?? 0.4;
    let sfxVolume = PROJECT.settings?.sfxVolume ?? 0.5;
    let textSpeed = PROJECT.settings?.textSpeed ?? 25;
    let autoSpeed = PROJECT.settings?.autoSpeed ?? 2000;
    let isFluidAspect = false;
    let currentDifficulty = PROJECT.titleScreen?.defaultDifficulty || 'easy';

    function isVarVisibleToPlayer(v) {
      return Boolean(v) && v.visibleToPlayer !== false;
    }

    function isVarShownInFooter(v) {
      return isVarVisibleToPlayer(v) && v.showInFooter !== false;
    }

    function getVisibleVarChangeLabels(effects) {
      if (!effects) return [];
      const labels = [];
      Object.entries(effects).forEach(([k, delta]) => {
        if (typeof delta !== 'number' || Number.isNaN(delta)) return;
        const vDef = (PROJECT.variables || []).find(v => v.key === k);
        if (vDef && !isVarVisibleToPlayer(vDef)) return;
        const sign = delta > 0 ? '+' + delta : String(delta);
        labels.push(sign + ' ' + (vDef ? vDef.name : k));
      });
      return labels;
    }

    function interpolateVars(str) {
      if (!str || str.indexOf('{') === -1) return str || '';
      return String(str).replace(/\{([a-zA-Z0-9_]+)\}/g, (match, rawKey) => {
        const key = String(rawKey).trim();
        if (key in variables) return String(variables[key]);
        const vDef = (PROJECT.variables || []).find(v => v.key.toLowerCase() === key.toLowerCase());
        if (vDef) return String(variables[vDef.key] ?? vDef.initialValue ?? 0);
        return match;
      });
    }

    function evalVarCond(cond) {
      if (!cond || !cond.variableKey) return true;
      const val = variables[cond.variableKey] ?? 0;
      const req = cond.value;
      switch (cond.operator) {
        case '>=': return val >= req;
        case '<=': return val <= req;
        case '>': return val > req;
        case '<': return val < req;
        case '==': return val === req;
        case '!=': return val !== req;
        default: return true;
      }
    }

    function shouldShowDialogue(d) {
      if (!d) return false;
      if (d.requiredItemId && !inventory.includes(d.requiredItemId)) return false;
      if (d.condition && !evalVarCond(d.condition)) return false;
      return true;
    }

    function findNextValidDialogue(scene, startIdx) {
      if (!scene || !Array.isArray(scene.dialogues)) return -1;
      for (let i = Math.max(0, startIdx); i < scene.dialogues.length; i++) {
        if (shouldShowDialogue(scene.dialogues[i])) return i;
      }
      return -1;
    }

    function evalChoiceLock(ch) {
      if (ch.requiredItemId && !inventory.includes(ch.requiredItemId)) {
        const reqItem = (PROJECT.items || []).find(i => i.id === ch.requiredItemId);
        return {
          isLocked: true,
          reason: ch.requiredItemFailedMessage || ('Requer: ' + (reqItem ? reqItem.name : ch.requiredItemId))
        };
      }
      const allConds = [];
      if (ch.condition && ch.condition.variableKey) allConds.push(ch.condition);
      if (Array.isArray(ch.conditions)) {
        ch.conditions.forEach(c => { if (c && c.variableKey) allConds.push(c); });
      }
      if (allConds.length === 0) return { isLocked: false, reason: '' };
      const logic = ch.conditionLogic || 'all';
      const passed = logic === 'any'
        ? allConds.some(c => evalVarCond(c))
        : allConds.every(c => evalVarCond(c));
      if (!passed) {
        const summary = allConds.map(c => c.variableKey + ' ' + c.operator + ' ' + c.value).join(logic === 'any' ? ' OU ' : ' E ');
        return { isLocked: true, reason: ch.conditionFailedMessage || ('Requer: ' + summary) };
      }
      return { isLocked: false, reason: '' };
    }

    function updateRollbackButton() {
      const btn = document.getElementById('btn-rollback');
      if (btn) btn.disabled = rollbackStack.length === 0;
    }

    function pushRollback() {
      rollbackStack.push({
        sceneId: currentSceneId,
        dialogueIndex: dialogueIndex,
        variables: Object.assign({}, variables),
        inventory: inventory.slice(),
        triggeredHotspots: triggeredHotspots.slice(),
        history: dialogueHistory.slice()
      });
      if (rollbackStack.length > 40) rollbackStack.shift();
      updateRollbackButton();
    }

    function rollbackStep() {
      if (rollbackStack.length === 0) return;
      const snap = rollbackStack.pop();
      updateRollbackButton();
      if (typeTimer) { clearInterval(typeTimer); typeTimer = null; }
      if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
      isTyping = false;
      skipDialogueSideEffects = true;
      currentSceneId = snap.sceneId;
      dialogueIndex = snap.dialogueIndex;
      variables = snap.variables || {};
      inventory = snap.inventory || [];
      triggeredHotspots = snap.triggeredHotspots || [];
      dialogueHistory = snap.history || [];
      isChoicesOpen = false;
      combiningSourceItemId = null;
      const choicesCont = document.getElementById('choices-container');
      if (choicesCont) choicesCont.style.display = 'none';
      const nvlChoicesCont = document.getElementById('nvl-choices-container');
      if (nvlChoicesCont) nvlChoicesCont.style.display = 'none';
      const obsBox = document.getElementById('pac-observation-box');
      if (obsBox) { obsBox.style.display = 'none'; obsBox.innerHTML = ''; }
      const endScreen = document.getElementById('ending-screen');
      if (endScreen) endScreen.style.display = 'none';
      playSfx('click');
      updateInventoryFooter();
      const attrModal = document.getElementById('modal-attributes');
      if (attrModal && attrModal.style.display !== 'none') {
        renderAttributesModalList();
      }
      renderSceneVisuals(PROJECT.scenes.find(s => s.id === currentSceneId) || PROJECT.scenes[0], false);
      renderDialogue();
    }

    function setGameDifficulty(mode) {
      currentDifficulty = mode;
      applyDifficulty();
      playSfx('choice');
    }

    function applyDifficulty() {
      const app = document.getElementById('app-container');
      const body = document.body;
      if (currentDifficulty === 'hard') {
        if (app) app.classList.add('difficulty-hard');
        if (body) body.classList.add('difficulty-hard');
      } else {
        if (app) app.classList.remove('difficulty-hard');
        if (body) body.classList.remove('difficulty-hard');
      }

      const badge = document.getElementById('hud-difficulty-badge');
      if (badge) {
        badge.innerHTML = currentDifficulty === 'hard' ? '🔴 Difícil' : '🟢 Fácil';
        badge.style.borderColor = currentDifficulty === 'hard' ? 'rgba(244, 63, 94, 0.4)' : 'rgba(16, 185, 129, 0.4)';
        badge.style.color = currentDifficulty === 'hard' ? '#fda4af' : '#6ee7b7';
      }

      const labelCur = document.getElementById('label-difficulty-current');
      if (labelCur) {
        labelCur.innerText = currentDifficulty === 'hard' ? '🔴 Difícil' : '🟢 Fácil';
      }

      const labelDesc = document.getElementById('label-diff-desc');
      if (labelDesc) {
        labelDesc.innerText = currentDifficulty === 'hard'
          ? 'Modo Difícil: Círculos brilhantes do Point & Click e avisos de atributos ocultados.'
          : 'Modo Fácil: Pistas visuais com círculos brilhantes e previsão de atributos ativadas.';
      }

      ['btn-diff-easy', 'setting-diff-easy'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
          if (currentDifficulty === 'easy') el.classList.add('active-easy');
          else el.classList.remove('active-easy');
        }
      });

      ['btn-diff-hard', 'setting-diff-hard'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
          if (currentDifficulty === 'hard') el.classList.add('active-hard');
          else el.classList.remove('active-hard');
        }
      });
    }

    // Web Audio Synthesizer
    let audioCtx = null;
    let masterGain = null;
    let bgmGain = null;
    let sfxGain = null;
    let currentBgmInterval = null;
    let activeOscillators = [];
    let customAudio = null;

    function initAudio() {
      if (audioCtx) return;
      try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContextClass();
        masterGain = audioCtx.createGain();
        masterGain.gain.setValueAtTime(isMuted ? 0 : 1, audioCtx.currentTime);
        masterGain.connect(audioCtx.destination);

        bgmGain = audioCtx.createGain();
        bgmGain.gain.setValueAtTime(bgmVolume, audioCtx.currentTime);
        bgmGain.connect(masterGain);

        sfxGain = audioCtx.createGain();
        sfxGain.gain.setValueAtTime(sfxVolume, audioCtx.currentTime);
        sfxGain.connect(masterGain);

        if (audioCtx.state === 'suspended') {
          audioCtx.resume();
        }
        document.getElementById('audio-unlock-banner').style.display = 'none';
      } catch(e) {
        console.warn('Web Audio not available', e);
      }
    }

    function unlockAudio() {
      initAudio();
      if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume();
      }
      playSfx('choice');
    }

    // Procedural SFX Player
    function playSfx(type, customUrl) {
      if (isMuted) return;
      initAudio();

      if (customUrl && (customUrl.startsWith('http') || customUrl.startsWith('data:audio'))) {
        try {
          const snd = new Audio(customUrl);
          snd.volume = sfxVolume;
          snd.play().catch(() => {});
          return;
        } catch(e) {}
      }

      if (!audioCtx) return;
      const t = audioCtx.currentTime;

      if (type === 'click') {
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(800, t);
        osc.frequency.exponentialRampToValueAtTime(400, t + 0.04);
        g.gain.setValueAtTime(0.3 * sfxVolume, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
        osc.connect(g);
        g.connect(sfxGain);
        osc.start(t);
        osc.stop(t + 0.04);
      } else if (type === 'choice') {
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(440, t);
        osc.frequency.exponentialRampToValueAtTime(880, t + 0.12);
        g.gain.setValueAtTime(0.4 * sfxVolume, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
        osc.connect(g);
        g.connect(sfxGain);
        osc.start(t);
        osc.stop(t + 0.12);
      } else if (type === 'dramatic') {
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(140, t);
        osc.frequency.exponentialRampToValueAtTime(55, t + 0.6);
        g.gain.setValueAtTime(0.5 * sfxVolume, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
        osc.connect(g);
        g.connect(sfxGain);
        osc.start(t);
        osc.stop(t + 0.6);
      } else if (type === 'chime') {
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(587.33, t);
        osc.frequency.exponentialRampToValueAtTime(1174.66, t + 0.3);
        g.gain.setValueAtTime(0.35 * sfxVolume, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
        osc.connect(g);
        g.connect(sfxGain);
        osc.start(t);
        osc.stop(t + 0.3);
      } else if (type === 'page_turn') {
        const bufferSize = audioCtx.sampleRate * 0.1;
        const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
        }
        const noise = audioCtx.createBufferSource();
        noise.buffer = buffer;
        const g = audioCtx.createGain();
        g.gain.setValueAtTime(0.2 * sfxVolume, t);
        noise.connect(g);
        g.connect(sfxGain);
        noise.start(t);
      }
    }

    // Procedural Ambient BGM
    function playBgm(theme) {
      stopBgm();
      if (isMuted || !theme || theme === 'none') return;
      initAudio();

      if (theme.startsWith('http') || theme.startsWith('data:audio')) {
        try {
          customAudio = new Audio(theme);
          customAudio.loop = true;
          customAudio.volume = bgmVolume;
          customAudio.play().catch(() => {});
          return;
        } catch(e) {}
      }

      if (!audioCtx) return;

      const chordPresets = {
        theme_mystery: [220, 261.63, 311.13, 392], // A minor dim
        theme_cafe: [261.63, 329.63, 392, 493.88], // C maj 7
        theme_dramatic: [130.81, 155.56, 196, 246.94], // Low tension
        theme_peaceful: [329.63, 392, 493.88, 587.33], // Em soft
        theme_adventure: [293.66, 369.99, 440, 587.33] // D maj
      };

      const notes = chordPresets[theme] || chordPresets.theme_mystery;
      let step = 0;

      function triggerArp() {
        if (!audioCtx) return;
        const freq = notes[step % notes.length];
        step++;

        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime);

        const now = audioCtx.currentTime;
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.08 * bgmVolume, now + 0.4);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 2.5);

        osc.connect(g);
        g.connect(bgmGain);
        osc.start(now);
        osc.stop(now + 2.6);
      }

      triggerArp();
      currentBgmInterval = setInterval(triggerArp, 1800);
    }

    function stopBgm() {
      if (currentBgmInterval) {
        clearInterval(currentBgmInterval);
        currentBgmInterval = null;
      }
      if (customAudio) {
        customAudio.pause();
        customAudio = null;
      }
    }

    // YouTube Playables SDK Bridge
    const YT = {
      init() {
        if (window.ytgame) {
          if (window.ytgame.game && window.ytgame.game.firstFrameReady) {
            window.ytgame.game.firstFrameReady();
          }
          if (window.ytgame.system && window.ytgame.system.onAudioStateChange) {
            window.ytgame.system.onAudioStateChange((muted) => {
              isMuted = muted;
              if (masterGain && audioCtx) {
                masterGain.gain.setValueAtTime(muted ? 0 : 1, audioCtx.currentTime);
              }
              document.getElementById('btn-audio').innerText = isMuted ? 'Som: MUDO' : 'Som: ON';
            });
          }
          if (window.ytgame.system && window.ytgame.system.onPause) {
            window.ytgame.system.onPause(() => {
              if (customAudio) customAudio.pause();
            });
          }
          if (window.ytgame.system && window.ytgame.system.onResume) {
            window.ytgame.system.onResume(() => {
              if (customAudio && !isMuted) customAudio.play().catch(()=>{});
            });
          }
        }
      },
      signalGameReady() {
        if (window.ytgame && window.ytgame.game && window.ytgame.game.gameReady) {
          window.ytgame.game.gameReady();
        }
      }
    };

    // Initialize Variables
    function initVars() {
      variables = {};
      if (Array.isArray(PROJECT.variables)) {
        PROJECT.variables.forEach(v => {
          variables[v.key] = v.initialValue || 0;
        });
      }
    }

    // Weather Effects Engine (rain, snow, fog, embers, vignette)
    let weatherAnimId = null;
    function startWeather(type) {
      const canvas = document.getElementById('weather-canvas');
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (weatherAnimId) cancelAnimationFrame(weatherAnimId);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (!type || type === 'none') return;

      canvas.width = canvas.parentElement.clientWidth || 1280;
      canvas.height = canvas.parentElement.clientHeight || 720;

      const particles = [];
      const count = type === 'rain' ? 120 : type === 'snow' ? 70 : type === 'embers' ? 50 : 25;

      for (let i = 0; i < count; i++) {
        particles.push({
          x: Math.random() * canvas.width,
          y: Math.random() * canvas.height,
          speed: type === 'rain' ? 8 + Math.random() * 6 : type === 'embers' ? -(0.8 + Math.random() * 1.6) : 1 + Math.random() * 2,
          length: type === 'rain' ? 12 + Math.random() * 10 : 3,
          radius: type === 'fog' ? 80 + Math.random() * 90 : Math.random() * 3 + 1,
          alpha: type === 'fog' ? 0.05 + Math.random() * 0.08 : Math.random() * 0.6 + 0.2
        });
      }

      function loop() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        if (type === 'rain') {
          ctx.strokeStyle = 'rgba(186, 230, 253, 0.6)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          particles.forEach(p => {
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x - 2, p.y + p.length);
            p.y += p.speed;
            p.x -= 1;
            if (p.y > canvas.height) { p.y = -10; p.x = Math.random() * canvas.width; }
          });
          ctx.stroke();
        } else if (type === 'snow') {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
          particles.forEach(p => {
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
            ctx.fill();
            p.y += p.speed;
            p.x += Math.sin(p.y * 0.02) * 0.5;
            if (p.y > canvas.height) { p.y = -5; p.x = Math.random() * canvas.width; }
          });
        } else if (type === 'embers') {
          particles.forEach(p => {
            ctx.fillStyle = 'rgba(251, 146, 60, ' + p.alpha + ')';
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
            ctx.fill();
            p.y += p.speed;
            p.x += Math.sin(p.y * 0.03) * 0.7;
            if (p.y < -10) { p.y = canvas.height + 10; p.x = Math.random() * canvas.width; }
          });
        } else if (type === 'fog') {
          particles.forEach(p => {
            ctx.fillStyle = 'rgba(226, 232, 240, ' + p.alpha + ')';
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
            ctx.fill();
            p.x += 0.35;
            if (p.x - p.radius > canvas.width) p.x = -p.radius;
          });
        } else if (type === 'vignette') {
          const g = ctx.createRadialGradient(canvas.width / 2, canvas.height / 2, canvas.width * 0.22, canvas.width / 2, canvas.height / 2, canvas.width * 0.75);
          g.addColorStop(0, 'rgba(0,0,0,0)');
          g.addColorStop(1, 'rgba(2,6,23,0.72)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }

        weatherAnimId = requestAnimationFrame(loop);
      }
      loop();
    }

    // Core Game Flow
    function startGame() {
      initAudio();
      YT.signalGameReady();
      initVars();
      inventory = [];
      triggeredHotspots = [];
      dialogueHistory = [];
      rollbackStack = [];
      updateRollbackButton();
      currentSceneId = PROJECT.initialSceneId || (PROJECT.scenes[0] && PROJECT.scenes[0].id);
      dialogueIndex = 0;
      document.getElementById('title-screen').style.display = 'none';
      document.getElementById('ending-screen').style.display = 'none';
      updateInventoryFooter();
      loadScene(currentSceneId);
    }

    function renderSceneVisuals(scene, triggerTransitionAnim) {
      if (!scene) return;
      const stageEl = document.getElementById('vn-stage');
      if (triggerTransitionAnim && stageEl) {
        const trans = scene.transition || 'fade';
        stageEl.classList.remove('trans-fade', 'trans-dissolve', 'trans-slide-left', 'trans-slide-right', 'trans-zoom');
        if (trans !== 'none') {
          void stageEl.offsetWidth;
          stageEl.classList.add('trans-' + trans);
        }
      }

      // Base background
      const bgImg = document.getElementById('stage-bg');
      if (scene.background && bgImg) {
        bgImg.src = resolveAssetUrl(scene.background);
      }

      // Base BGM
      const targetBgm = scene.bgmTheme || PROJECT.titleScreen?.bgmTheme;
      if (targetBgm && targetBgm !== currentPlayingBgm) {
        currentPlayingBgm = targetBgm;
        playBgm(targetBgm);
      }

      // Update Weather
      startWeather(scene.weatherEffect);

      // Render Stage Characters
      renderCharacters(scene.charactersOnStage || []);

      // Render Custom Layers
      renderCustomLayers(scene.customLayers || []);

      // Point & Click Mode support
      const isPac = scene.mode === 'point_and_click';
      if (isPac && stageEl) {
        stageEl.classList.add('pac-stage');
      } else if (stageEl) {
        stageEl.classList.remove('pac-stage');
      }
      renderPacHotspots(scene.hotspots || [], isPac);
    }

    function recordCollectibleCG(scene) {
      if (!scene || !scene.isCollectibleCG) return;
      try {
        const key = 'vn_unlocked_cgs_' + PROJECT.id;
        const list = JSON.parse(localStorage.getItem(key) || '[]');
        if (!list.includes(scene.id)) {
          list.push(scene.id);
          localStorage.setItem(key, JSON.stringify(list));
        }
      } catch(e) {}
    }

    function loadScene(sceneId) {
      const scene = PROJECT.scenes.find(s => s.id === sceneId) || PROJECT.scenes[0];
      if (!scene) return;
      currentSceneId = scene.id;
      isChoicesOpen = false;
      const obsBox = document.getElementById('pac-observation-box');
      if (obsBox) obsBox.style.display = 'none';
      const choicesCont = document.getElementById('choices-container');
      if (choicesCont) choicesCont.style.display = 'none';
      recordCollectibleCG(scene);
      const firstIdx = findNextValidDialogue(scene, 0);
      dialogueIndex = firstIdx !== -1 ? firstIdx : (scene.dialogues ? scene.dialogues.length : 0);

      renderSceneVisuals(scene, true);
      updateInventoryFooter();
      renderDialogue();
    }

    function resolveActorSpriteUrl(actor, activeExpression) {
      const expr = activeExpression || (actor && actor.expression) || 'neutral';
      const key = (actor && actor.characterId) || '';
      const nameKey = actor && actor.name ? actor.name.toLowerCase() : '';
      const entry = CHAR_ASSETS[key] || CHAR_ASSETS[nameKey];
      const exprSprite = entry && entry.expressions && (entry.expressions[expr] || entry.expressions.neutral);
      const rawUrl = exprSprite || (actor && actor.characterImage) || (entry && entry.avatar) || '';
      return resolveAssetUrl(rawUrl);
    }

    function renderCharacters(actors, activeDialogue) {
      const stage = document.getElementById('characters-stage');
      stage.innerHTML = '';
      let list = actors || [];
      if (list.length === 0 && activeDialogue) {
        const fallbackSprite = activeDialogue.characterImage
          ? resolveAssetUrl(activeDialogue.characterImage)
          : resolveActorSpriteUrl({ characterId: activeDialogue.characterId, name: activeDialogue.speaker }, activeDialogue.expression);
        if (fallbackSprite) {
          list = [{
            id: 'single_active_char',
            characterId: activeDialogue.characterId || 'speaker',
            name: activeDialogue.speaker || 'Narrador',
            characterImage: fallbackSprite,
            position: activeDialogue.position || 'center',
            expression: activeDialogue.expression || 'neutral'
          }];
        }
      }
      list.forEach(actor => {
        const wrap = document.createElement('div');
        wrap.className = 'actor-container';
        wrap.id = 'actor-' + (actor.characterId || actor.id);

        const spClean = activeDialogue && activeDialogue.speaker ? activeDialogue.speaker.trim().toLowerCase() : '';
        const acName = (actor.name || '').trim().toLowerCase();
        const isSpeaking = Boolean(activeDialogue && (
          (activeDialogue.activeCharacterId && (activeDialogue.activeCharacterId === actor.characterId || activeDialogue.activeCharacterId === actor.id)) ||
          (spClean && acName && (acName.includes(spClean) || spClean.includes(acName))) ||
          (spClean && (actor.characterId || '').toLowerCase() === spClean)
        ));
        const activeExpr = (isSpeaking && activeDialogue && activeDialogue.expression) || actor.expression || 'neutral';
        const resolvedUrl = resolveActorSpriteUrl(actor, activeExpr);
        if (!resolvedUrl) return;

        const transforms = [];
        if (typeof actor.customX === 'number') {
          wrap.style.position = 'absolute';
          wrap.style.left = actor.customX + '%';
          wrap.style.bottom = (typeof actor.customY === 'number' ? actor.customY : 0) + '%';
          transforms.push('translateX(-50%)');
        }
        if (typeof actor.scale === 'number' && actor.scale !== 1) {
          transforms.push('scale(' + actor.scale + ')');
        }
        if (actor.isFlipped) {
          transforms.push('scaleX(-1)');
        }
        if (transforms.length > 0) {
          wrap.style.transform = transforms.join(' ');
        }
        if (typeof actor.opacity === 'number') {
          wrap.style.opacity = String(actor.opacity);
        }

        const img = document.createElement('img');
        img.className = 'actor-img';
        img.src = resolvedUrl;
        img.alt = actor.name || '';
        wrap.appendChild(img);
        stage.appendChild(wrap);
      });
    }

    function renderCustomLayers(layers) {
      const cont = document.getElementById('custom-layers-container');
      cont.innerHTML = '';
      layers.forEach(layer => {
        if (!layer.enabled) return;
        const el = document.createElement(layer.type === 'video' ? 'video' : 'img');
        el.src = resolveAssetUrl(layer.url);
        el.style.position = 'absolute';
        el.style.inset = '0';
        el.style.width = '100%';
        el.style.height = '100%';
        el.style.objectFit = 'cover';
        el.style.opacity = String(typeof layer.opacity === 'number' ? layer.opacity : 1);
        el.style.mixBlendMode = layer.blendMode || 'normal';
        if (typeof layer.zIndex === 'number') el.style.zIndex = String(layer.zIndex);
        if (layer.type === 'video') {
          el.autoplay = true;
          el.loop = layer.loop !== false;
          el.muted = true;
        }
        cont.appendChild(el);
      });
    }

    let triggeredHotspots = [];

    function renderPacHotspots(hotspots, isPac) {
      const container = document.getElementById('pac-hotspots-container');
      if (!container) return;
      container.innerHTML = '';
      if (!isPac || !hotspots) return;

      hotspots.forEach(h => {
        if (h.consumedOnce && triggeredHotspots.includes(h.id)) return;

        const radius = h.radius || 36;
        const el = document.createElement('div');
        el.className = 'pac-hotspot';
        el.id = 'hotspot-' + h.id;
        el.style.left = h.x + '%';
        el.style.top = h.y + '%';
        el.style.width = (radius * 2) + 'px';
        el.style.height = (radius * 2) + 'px';
        el.title = currentDifficulty === 'hard' ? '' : h.title;

        // Inner glowing circle (Smoothly appears on hover and disappears on leave)
        const glow = document.createElement('div');
        glow.className = 'pac-glow';

        const dot = document.createElement('div');
        dot.className = 'pac-pulse-dot';
        glow.appendChild(dot);

        const tooltip = document.createElement('div');
        tooltip.className = 'pac-tooltip';
        tooltip.innerText = '✦ ' + h.title;

        el.appendChild(tooltip);
        el.appendChild(glow);

        el.onclick = (e) => {
          e.stopPropagation();
          handleHotspotClick(h);
        };

        container.appendChild(el);
      });
    }

    function handleHotspotClick(h) {
      if (h.requiredItemId && !inventory.includes(h.requiredItemId)) {
        playSfx('warning');
        const reqItem = (PROJECT.items || []).find(i => i.id === h.requiredItemId);
        showToast(h.requiredItemFailedMessage || ('Trancado! Requer: ' + (reqItem ? reqItem.name : 'Item Especial')));
        return;
      }

      // SFX
      playSfx(h.sfx || (h.actionType === 'change_scene' ? 'gate_creak' : h.actionType === 'collect_item' ? 'chime' : 'click'));

      // Item reward
      let stateChanged = false;
      if (h.itemRewardId && !inventory.includes(h.itemRewardId)) {
        inventory.push(h.itemRewardId);
        const itemObj = (PROJECT.items || []).find(i => i.id === h.itemRewardId);
        showToast('✦ Item Encontrado: ' + (itemObj ? itemObj.name : h.itemRewardId));
        stateChanged = true;
      }

      // Variable effects (filter visibleToPlayer for player toasts)
      if (h.variableEffects) {
        Object.entries(h.variableEffects).forEach(([k, delta]) => {
          variables[k] = (variables[k] || 0) + delta;
        });
        const visChanges = getVisibleVarChangeLabels(h.variableEffects);
        if (visChanges.length > 0 && !h.itemRewardId && currentDifficulty !== 'hard') {
          showToast(visChanges.join('  ·  '));
        }
        stateChanged = true;
      }

      if (stateChanged) {
        refreshInteractiveViews();
      }

      // Consumed once
      if (h.consumedOnce) {
        if (!triggeredHotspots.includes(h.id)) triggeredHotspots.push(h.id);
        const el = document.getElementById('hotspot-' + h.id);
        if (el) el.remove();
      }

      // Dialogue text observation or scene transition
      if (h.customDialogueText) {
        const interpolatedText = interpolateVars(h.customDialogueText);
        const spk = h.speaker || 'Arthur';
        dialogueHistory.push({ speaker: spk, text: interpolatedText });
        showObservationDialog(h.title, spk, interpolatedText, h.targetSceneId);
      } else if (h.targetSceneId) {
        pushRollback();
        loadScene(h.targetSceneId);
      }
    }

    function showObservationDialog(title, speaker, text, targetSceneId) {
      const obsBox = document.getElementById('pac-observation-box');
      if (!obsBox) return;
      obsBox.innerHTML = '';

      const header = document.createElement('div');
      header.style.display = 'flex';
      header.style.justifyContent = 'space-between';
      header.style.alignItems = 'center';
      header.style.gap = '0.5rem';
      header.innerHTML = '<span style="background: #f59e0b; color: #020617; font-weight: 800; padding: 0.15rem 0.6rem; border-radius: 9999px; font-size: 0.72rem; text-transform: uppercase;">✦ ' + escapeHtml(speaker || title) + '</span><span style="font-size: 0.72rem; color: #94a3b8;">' + escapeHtml(title) + '</span>';
      obsBox.appendChild(header);

      const body = document.createElement('p');
      body.style.color = '#f1f5f9';
      body.style.fontSize = '0.95rem';
      body.style.lineHeight = '1.5';
      body.innerText = text;
      obsBox.appendChild(body);

      const actions = document.createElement('div');
      actions.style.display = 'flex';
      actions.style.justifyContent = 'flex-end';
      actions.style.gap = '0.5rem';
      actions.style.paddingTop = '0.45rem';
      actions.style.borderTop = '1px solid rgba(255,255,255,0.1)';

      if (targetSceneId) {
        const goBtn = document.createElement('button');
        goBtn.className = 'title-btn title-btn-primary';
        goBtn.style.padding = '0.4rem 0.9rem';
        goBtn.style.fontSize = '0.78rem';
        goBtn.innerText = 'Acessar Passagem ➔';
        goBtn.onclick = (e) => {
          e.stopPropagation();
          pushRollback();
          obsBox.style.display = 'none';
          loadScene(targetSceneId);
        };
        actions.appendChild(goBtn);
      } else {
        const okBtn = document.createElement('button');
        okBtn.className = 'btn-icon';
        okBtn.innerText = 'Entendido';
        okBtn.onclick = (e) => {
          e.stopPropagation();
          obsBox.style.display = 'none';
        };
        actions.appendChild(okBtn);
      }

      obsBox.appendChild(actions);
      obsBox.style.display = 'flex';
    }

    function renderDialogue() {
      const scene = PROJECT.scenes.find(s => s.id === currentSceneId);
      if (!scene) return;

      const dialogue = scene.dialogues && scene.dialogues[dialogueIndex];
      const choicesCont = document.getElementById('choices-container');
      const nvlEl = document.getElementById('nvl-overlay');
      const hudEl = document.getElementById('dialogue-hud');
      const isNvl = scene.dialogueMode === 'nvl';

      if (!dialogue) {
        renderCharacters(scene.charactersOnStage || [], null);
        // End of dialogues in this scene
        if (scene.mode === 'point_and_click' && !scene.isEnding) {
          if (nvlEl) nvlEl.style.display = 'none';
          if (scene.choices && scene.choices.length > 0) {
            isChoicesOpen = true;
            if (hudEl) hudEl.style.display = 'none';
            renderChoices(scene.choices, choicesCont);
          } else {
            isChoicesOpen = false;
            if (choicesCont) choicesCont.style.display = 'none';
            if (hudEl) {
              hudEl.style.display = 'flex';
              document.getElementById('speaker-name').innerText = 'Exploração (Point & Click)';
              document.getElementById('dialogue-content').innerText = 'Explore o cenário interagindo com os pontos disponíveis na tela.';
              const avatarWrap = document.getElementById('speaker-avatar-wrap');
              if (avatarWrap) avatarWrap.style.display = 'none';
            }
          }
        } else if (scene.isEnding) {
          isChoicesOpen = false;
          if (nvlEl) nvlEl.style.display = 'none';
          showEnding(scene.endingId);
        } else if (scene.choices && scene.choices.length > 0) {
          isChoicesOpen = true;
          if (isNvl && nvlEl) {
            if (hudEl) hudEl.style.display = 'none';
            if (choicesCont) choicesCont.style.display = 'none';
            nvlEl.style.display = 'flex';
            renderNvlLines(scene, false);
            let nvlChoices = document.getElementById('nvl-choices-container');
            if (!nvlChoices) {
              nvlChoices = document.createElement('div');
              nvlChoices.id = 'nvl-choices-container';
              nvlChoices.style.display = 'flex';
              nvlChoices.style.flexDirection = 'column';
              nvlChoices.style.gap = '0.5rem';
              nvlChoices.style.paddingTop = '0.75rem';
              nvlChoices.style.borderTop = '1px solid rgba(255,255,255,0.12)';
              nvlChoices.onclick = (e) => e.stopPropagation();
              nvlEl.appendChild(nvlChoices);
            }
            renderChoices(scene.choices, nvlChoices);
            nvlEl.scrollTop = nvlEl.scrollHeight;
          } else {
            if (nvlEl) nvlEl.style.display = 'none';
            if (hudEl) hudEl.style.display = 'flex';
            renderChoices(scene.choices, choicesCont);
          }
        } else if (scene.nextSceneId) {
          isChoicesOpen = false;
          if (nvlEl) nvlEl.style.display = 'none';
          loadScene(scene.nextSceneId);
        } else {
          isChoicesOpen = false;
          if (nvlEl) nvlEl.style.display = 'none';
          if (choicesCont) choicesCont.style.display = 'none';
          if (hudEl) {
            hudEl.style.display = 'flex';
            document.getElementById('speaker-name').innerText = 'Aviso de Fluxo';
            document.getElementById('dialogue-content').innerText = 'Fim dos diálogos desta cena (nenhuma escolha, próxima cena ou final configurado).';
          }
        }
        return;
      }

      isChoicesOpen = false;
      if (choicesCont) choicesCont.style.display = 'none';

      // Update stage character sprites dynamically per expression
      renderCharacters(scene.charactersOnStage || [], dialogue);

      // Resolve mid-scene background & BGM overrides up to dialogueIndex
      let effBg = scene.background;
      let effBgm = scene.bgmTheme || PROJECT.titleScreen?.bgmTheme;
      for (let i = 0; i <= dialogueIndex && i < (scene.dialogues || []).length; i++) {
        const d = scene.dialogues[i];
        if (d && shouldShowDialogue(d)) {
          if (d.backgroundOverride) effBg = d.backgroundOverride;
          if (d.bgmOverride) effBgm = d.bgmOverride;
        }
      }
      const bgImg = document.getElementById('stage-bg');
      if (bgImg && effBg) {
        const resolvedBg = resolveAssetUrl(effBg);
        if (bgImg.getAttribute('src') !== resolvedBg) bgImg.src = resolvedBg;
      }
      if (effBgm && effBgm !== currentPlayingBgm) {
        currentPlayingBgm = effBgm;
        playBgm(effBgm);
      }

      const suppressEffects = skipDialogueSideEffects;
      skipDialogueSideEffects = false;

      // Apply dialogue-level side effects (only show visibleToPlayer variable changes in toast)
      if (!suppressEffects && dialogue.variableEffects) {
        Object.entries(dialogue.variableEffects).forEach(([k, delta]) => {
          variables[k] = (variables[k] ?? 0) + delta;
        });
        const visChanges = getVisibleVarChangeLabels(dialogue.variableEffects);
        if (visChanges.length > 0 && currentDifficulty !== 'hard') {
          showToast(visChanges.join('  ·  '));
        }
        updateInventoryFooter();
      }

      // Dialogue Item Reward
      if (!suppressEffects && dialogue.itemRewardId && !inventory.includes(dialogue.itemRewardId)) {
        inventory.push(dialogue.itemRewardId);
        playSfx('chime');
        const rItem = (PROJECT.items || []).find(i => i.id === dialogue.itemRewardId);
        showToast('✦ Item Obtido: ' + (rItem ? rItem.name : dialogue.itemRewardId));
        updateInventoryFooter();
      }

      const finalText = interpolateVars(dialogue.text || '');
      currentNvlFullText = finalText;

      // Play SFX
      if (!suppressEffects && dialogue.sfx && dialogue.sfx !== 'none') {
        playSfx(dialogue.sfx, dialogue.customSfxUrl);
      }

      // Highlight active actor
      const actors = document.querySelectorAll('.actor-container');
      actors.forEach(act => {
        if (dialogue.activeCharacterId && act.id === 'actor-' + dialogue.activeCharacterId) {
          act.classList.add('actor-focused');
          act.classList.remove('actor-dimmed');
        } else if (dialogue.activeCharacterId) {
          act.classList.add('actor-dimmed');
          act.classList.remove('actor-focused');
        } else {
          act.classList.remove('actor-focused', 'actor-dimmed');
        }
      });

      // Add to backlog
      if (!suppressEffects) {
        dialogueHistory.push({
          speaker: dialogue.speaker || 'Narrador',
          text: finalText
        });
      }

      if (isNvl && nvlEl) {
        if (hudEl) hudEl.style.display = 'none';
        nvlEl.style.display = 'flex';
        renderNvlLines(scene, true, finalText);
        nvlEl.scrollTop = nvlEl.scrollHeight;
        return;
      }

      if (nvlEl) nvlEl.style.display = 'none';
      if (hudEl) hudEl.style.display = 'flex';

      // Update speaker badge & avatar
      document.getElementById('speaker-name').innerText = dialogue.speaker || 'Narrador';
      const avatarWrap = document.getElementById('speaker-avatar-wrap');
      const avatarImg = document.getElementById('speaker-avatar-img');

      if (dialogue.characterImage) {
        avatarImg.src = resolveAssetUrl(dialogue.characterImage);
        avatarWrap.style.display = 'block';
      } else {
        avatarWrap.style.display = 'none';
      }

      // Typewriter Effect
      typewriter(finalText);
    }

    function typewriter(fullText, targetEl) {
      if (typeTimer) clearInterval(typeTimer);
      const contentEl = targetEl || document.getElementById('dialogue-content');
      contentEl.innerHTML = '';
      isTyping = true;
      let charIdx = 0;

      typeTimer = setInterval(() => {
        if (charIdx < fullText.length) {
          contentEl.innerText += fullText[charIdx];
          charIdx++;
        } else {
          clearInterval(typeTimer);
          typeTimer = null;
          isTyping = false;
          if (autoPlay) scheduleAutoAdvance();
        }
      }, textSpeed);
    }

    function handleDialogueClick() {
      const scene = PROJECT.scenes.find(s => s.id === currentSceneId);
      const dialogue = scene && scene.dialogues && scene.dialogues[dialogueIndex];

      if (isTyping && dialogue) {
        // Instant complete
        if (typeTimer) clearInterval(typeTimer);
        typeTimer = null;
        const target = scene.dialogueMode === 'nvl'
          ? (document.getElementById('nvl-active-span') || document.getElementById('dialogue-content'))
          : document.getElementById('dialogue-content');
        if (target) target.innerText = currentNvlFullText || interpolateVars(dialogue.text || '');
        isTyping = false;
        if (autoPlay) scheduleAutoAdvance();
      } else {
        advanceDialogue();
      }
    }

    function advanceDialogue() {
      if (autoTimer) clearTimeout(autoTimer);
      const scene = PROJECT.scenes.find(s => s.id === currentSceneId);
      pushRollback();
      const nextIdx = findNextValidDialogue(scene, dialogueIndex + 1);
      dialogueIndex = nextIdx !== -1 ? nextIdx : (scene && scene.dialogues ? scene.dialogues.length : dialogueIndex + 1);
      renderDialogue();
    }

    function scheduleAutoAdvance() {
      if (autoTimer) clearTimeout(autoTimer);
      autoTimer = setTimeout(() => {
        if (autoPlay && !isTyping) {
          advanceDialogue();
        }
      }, autoSpeed);
    }

    function renderNvlLines(scene, animateLast, lastText) {
      const nvlEl = document.getElementById('nvl-overlay');
      if (!nvlEl || !scene) return;
      nvlEl.innerHTML = '';
      const sliceEnd = Math.min((scene.dialogues || []).length, dialogueIndex + 1);
      const visibleLines = (scene.dialogues || []).slice(0, sliceEnd).filter(d => shouldShowDialogue(d));
      visibleLines.forEach((d, idx) => {
        const lineEl = document.createElement('div');
        const isLast = idx === visibleLines.length - 1;
        lineEl.className = 'nvl-line' + (isLast && animateLast ? '' : ' nvl-line-past');
        const spHtml = (d.speaker && d.speaker.toLowerCase() !== 'narrador')
          ? '<span class="nvl-speaker">' + escapeHtml(d.speaker) + ':</span>'
          : '';
        const rendered = (isLast && animateLast) ? '' : escapeHtml(interpolateVars(d.text || ''));
        lineEl.innerHTML = spHtml + '<span id="' + (isLast && animateLast ? 'nvl-active-span' : '') + '">' + rendered + '</span>';
        nvlEl.appendChild(lineEl);
      });
      if (animateLast) {
        typewriter(lastText || '', document.getElementById('nvl-active-span'));
      }
    }

    function renderChoices(choices, targetContainer) {
      const cont = targetContainer || document.getElementById('choices-container');
      if (!cont) return;
      cont.innerHTML = '';
      cont.style.display = 'flex';

      const evals = (choices || []).map(ch => ({ ch, lockEval: evalChoiceLock(ch) }));
      const unlockedCount = evals.filter(item => !item.lockEval.isLocked).length;
      const allLocked = evals.length > 0 && unlockedCount === 0;
      const visibleEvals = evals.filter(item => !item.lockEval.isLocked || item.ch.showWhenLocked === true);

      if (allLocked) {
        const warn = document.createElement('div');
        warn.style.width = '100%';
        warn.style.padding = '0.75rem 1rem';
        warn.style.borderRadius = '0.75rem';
        warn.style.background = 'rgba(136, 19, 55, 0.85)';
        warn.style.border = '1px solid rgba(244, 63, 94, 0.55)';
        warn.style.color = '#fecdd3';
        warn.style.fontSize = '0.82rem';
        warn.style.display = 'flex';
        warn.style.flexWrap = 'wrap';
        warn.style.justifyContent = 'space-between';
        warn.style.alignItems = 'center';
        warn.style.gap = '0.6rem';
        warn.innerHTML = '<span>⚠ Nenhuma escolha disponível neste estado (variáveis ou itens insuficientes). Use/combine itens na mochila ou volte uma etapa.</span>';
        if (rollbackStack.length > 0) {
          const backBtn = document.createElement('button');
          backBtn.className = 'btn-icon';
          backBtn.innerText = '↩ Voltar Etapa';
          backBtn.onclick = (e) => {
            e.stopPropagation();
            rollbackStep();
          };
          warn.appendChild(backBtn);
        }
        cont.appendChild(warn);
      }

      visibleEvals.forEach(({ ch, lockEval }) => {
        const btn = document.createElement('button');
        btn.className = 'choice-btn';

        const isLocked = lockEval.isLocked;
        const lockReason = isLocked && lockEval.reason ? '🔒 ' + lockEval.reason : '';

        btn.disabled = isLocked;
        btn.innerHTML = '<span>' + escapeHtml(interpolateVars(ch.text)) + (lockReason ? ' <small style="color: #fda4af; margin-left: 0.45rem;">(' + escapeHtml(lockReason) + ')</small>' : '') + '</span>';

        if (ch.previewEffectText && currentDifficulty !== 'hard') {
          const badge = document.createElement('span');
          badge.className = 'choice-badge';
          badge.innerText = ch.previewEffectText;
          btn.appendChild(badge);
        }

        btn.onclick = (e) => {
          e.stopPropagation();
          if (isLocked) return;
          pushRollback();
          playSfx('choice');
          // Apply variable effects (and toast visible ones in non-hard mode)
          if (ch.variableEffects) {
            Object.keys(ch.variableEffects).forEach(k => {
              variables[k] = (variables[k] ?? 0) + ch.variableEffects[k];
            });
            const visChanges = getVisibleVarChangeLabels(ch.variableEffects);
            if (visChanges.length > 0 && currentDifficulty !== 'hard' && (!ch.itemRewards || ch.itemRewards.length === 0)) {
              showToast(visChanges.join('  ·  '));
            }
          }

          // Process Item Rewards
          if (ch.itemRewards && ch.itemRewards.length > 0) {
            const newlyAdded = [];
            ch.itemRewards.forEach(id => {
              if (!inventory.includes(id)) {
                inventory.push(id);
                newlyAdded.push(id);
              }
            });
            if (newlyAdded.length > 0) {
              playSfx('chime');
              const names = newlyAdded.map(id => {
                const item = (PROJECT.items || []).find(i => i.id === id);
                return item ? item.name : id;
              }).join(', ');
              showToast('✦ Item Obtido: ' + names);
            }
          }

          // Process Item Removals
          if (ch.itemRemovals && ch.itemRemovals.length > 0) {
            inventory = inventory.filter(id => !ch.itemRemovals.includes(id));
          }

          isChoicesOpen = false;
          cont.style.display = 'none';
          updateInventoryFooter();
          loadScene(ch.targetSceneId);
        };

        cont.appendChild(btn);
      });
    }

    function resolveEnding(endingId) {
      const endings = PROJECT.endings || [];
      if (endings.length === 0) return null;
      if (endingId) {
        const explicit = endings.find(e => e.id === endingId);
        if (explicit) return explicit;
      }
      const conditional = endings.find(e => {
        if (!Array.isArray(e.requiredConditions) || e.requiredConditions.length === 0) return false;
        return e.requiredConditions.every(c => evalVarCond(c));
      });
      return conditional || endings[0];
    }

    function showEnding(endingId) {
      const endScreen = document.getElementById('ending-screen');
      const ending = resolveEnding(endingId);

      const titleEl = document.getElementById('ending-title-text');
      const descEl = document.getElementById('ending-desc-text');
      const typeEl = document.getElementById('ending-badge-type');
      const attrSummaryEl = document.getElementById('ending-attributes-summary');

      if (ending) {
        titleEl.innerText = ending.title;
        descEl.innerText = ending.description;
        typeEl.innerText = 'Final: ' + (ending.type || 'Concluído').toUpperCase();
        // Record in unlocked endings
        try {
          const key = 'vn_unlocked_' + PROJECT.id;
          const list = JSON.parse(localStorage.getItem(key) || '[]');
          if (!list.includes(ending.id)) {
            list.push(ending.id);
            localStorage.setItem(key, JSON.stringify(list));
          }
        } catch(e) {}
      } else {
        titleEl.innerText = 'Fim da História';
        descEl.innerText = 'Você completou este caminho narrativo.';
        typeEl.innerText = 'Final Alcançado';
      }

      if (attrSummaryEl) {
        const visibleVars = (PROJECT.variables || []).filter(isVarVisibleToPlayer);
        if (visibleVars.length > 0) {
          attrSummaryEl.style.display = 'block';
          attrSummaryEl.innerHTML = '<div style="font-size: 0.72rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #94a3b8; margin-bottom: 0.5rem;">Pontuação Final dos Atributos</div>';
          const listWrap = document.createElement('div');
          listWrap.style.display = 'flex';
          listWrap.style.flexDirection = 'column';
          listWrap.style.gap = '0.35rem';
          listWrap.style.maxHeight = '140px';
          listWrap.style.overflowY = 'auto';
          visibleVars.forEach(v => {
            const val = variables[v.key] ?? v.initialValue;
            const row = document.createElement('div');
            row.style.display = 'flex';
            row.style.justifyContent = 'space-between';
            row.style.fontSize = '0.82rem';
            row.innerHTML = '<span style="color: #e2e8f0;">' + escapeHtml(v.name) + '</span><b style="color: #fbbf24; font-family: monospace;">' + val + '</b>';
            listWrap.appendChild(row);
          });
          attrSummaryEl.appendChild(listWrap);
        } else {
          attrSummaryEl.style.display = 'none';
        }
      }

      endScreen.style.display = 'flex';
      playSfx('dramatic');
    }

    function returnToTitleScreen() {
      document.getElementById('ending-screen').style.display = 'none';
      document.getElementById('title-screen').style.display = 'flex';
      stopBgm();
      if (PROJECT.titleScreen?.bgmTheme) {
        playBgm(PROJECT.titleScreen.bgmTheme);
      }
    }

    // Toggle controls
    function toggleAutoPlay() {
      autoPlay = !autoPlay;
      document.getElementById('btn-auto').innerText = autoPlay ? 'Auto: ON' : 'Auto: OFF';
      if (autoPlay && !isTyping) scheduleAutoAdvance();
    }

    function toggleMute() {
      isMuted = !isMuted;
      if (masterGain && audioCtx) {
        masterGain.gain.setValueAtTime(isMuted ? 0 : 1, audioCtx.currentTime);
      }
      if (customAudio) customAudio.muted = isMuted;
      document.getElementById('btn-audio').innerText = isMuted ? 'Som: MUDO' : 'Som: ON';
    }

    function toggleAspect() {
      isFluidAspect = !isFluidAspect;
      const stage = document.getElementById('vn-stage');
      if (isFluidAspect) {
        stage.classList.remove('aspect-cinema');
      } else {
        stage.classList.add('aspect-cinema');
      }
    }

    function toggleFullscreen() {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      } else {
        document.exitFullscreen().catch(() => {});
      }
    }

    // Modal Helpers
    function openModal(id) {
      document.getElementById(id).style.display = 'flex';
    }
    function closeModal(id) {
      document.getElementById(id).style.display = 'none';
    }

    function openBacklogModal() {
      const cont = document.getElementById('backlog-content');
      cont.innerHTML = '';
      if (dialogueHistory.length === 0) {
        cont.innerHTML = '<div style="color: #64748b; text-align: center;">Nenhuma fala registrada ainda.</div>';
      } else {
        dialogueHistory.forEach(item => {
          const div = document.createElement('div');
          div.innerHTML = '<b style="color: #f59e0b;">' + escapeHtml(item.speaker) + ':</b> ' + escapeHtml(item.text);
          cont.appendChild(div);
        });
      }
      openModal('modal-backlog');
    }

    function renderAttributesModalList() {
      const cont = document.getElementById('attributes-list');
      if (!cont) return;
      cont.innerHTML = '';
      // Strictly honor visibleToPlayer: internal variables must never appear in exported player UI
      const vars = (PROJECT.variables || []).filter(isVarVisibleToPlayer);
      if (vars.length === 0) {
        cont.innerHTML = '<div style="color: #64748b; text-align: center; padding: 1.5rem 0;">Nenhum atributo visível ao jogador neste jogo.</div>';
      } else {
        vars.forEach(v => {
          const currentVal = variables[v.key] ?? v.initialValue;
          const min = typeof v.min === 'number' ? v.min : 0;
          const max = typeof v.max === 'number' ? v.max : 10;
          const range = max - min;
          const pct = Math.max(0, Math.min(100, ((currentVal - min) / (range || 1)) * 100));
          const color = v.color || '#f59e0b';

          const row = document.createElement('div');
          row.style.padding = '0.75rem';
          row.style.background = '#1e293b';
          row.style.border = '1px solid rgba(255,255,255,0.08)';
          row.style.borderRadius = '0.65rem';
          row.innerHTML =
            '<div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; margin-bottom:0.25rem;">' +
              '<span style="font-weight:600; color:#f8fafc;">' + escapeHtml(v.name) + '</span>' +
              '<b style="color: #fbbf24; font-family: monospace;">' + currentVal + '</b>' +
            '</div>' +
            (v.description ? '<div style="font-size:0.75rem; color:#94a3b8; margin-bottom:0.45rem;">' + escapeHtml(v.description) + '</div>' : '') +
            '<div style="width:100%; height:6px; background:#0f172a; border-radius:9999px; overflow:hidden;">' +
              '<div style="height:100%; width:' + pct + '%; background:' + escapeHtml(color) + '; transition:width 0.3s;"></div>' +
            '</div>';
          cont.appendChild(row);
        });
      }
    }

    function toggleAttributesModal() {
      renderAttributesModalList();
      openModal('modal-attributes');
    }

    function clearGalleryConfirm() {
      try {
        localStorage.removeItem('vn_unlocked_' + PROJECT.id);
        localStorage.removeItem('vn_unlocked_cgs_' + PROJECT.id);
        showToast('Galeria de finais e CGs limpa.');
        openEndingsModal();
      } catch(e) {
        showToast('Falha ao limpar galeria.');
      }
    }

    function openEndingsModal() {
      const grid = document.getElementById('endings-grid');
      grid.innerHTML = '';
      let unlocked = [];
      let unlockedCGs = [];
      try {
        unlocked = JSON.parse(localStorage.getItem('vn_unlocked_' + PROJECT.id) || '[]');
        unlockedCGs = JSON.parse(localStorage.getItem('vn_unlocked_cgs_' + PROJECT.id) || '[]');
      } catch(e) {}

      (PROJECT.endings || []).forEach(e => {
        const isUn = unlocked.includes(e.id);
        const card = document.createElement('div');
        card.style.padding = '1rem';
        card.style.background = isUn ? '#1e293b' : '#0f172a';
        card.style.border = isUn ? '1px solid #f59e0b' : '1px solid #334155';
        card.style.borderRadius = '0.75rem';
        card.innerHTML = '<div style="font-weight: 700; color: ' + (isUn ? '#fbbf24' : '#64748b') + ';">' + (isUn ? escapeHtml(e.title) : '??? (Bloqueado)') + '</div><div style="font-size: 0.85rem; color: #94a3b8; margin-top: 0.35rem;">' + (isUn ? escapeHtml(e.description) : 'Explore caminhos diferentes para desvendar este final.') + '</div>';
        grid.appendChild(card);
      });

      const cgScenes = (PROJECT.scenes || []).filter(s => s.isCollectibleCG);
      if (cgScenes.length > 0) {
        const cgHeader = document.createElement('div');
        cgHeader.style.fontSize = '0.8rem';
        cgHeader.style.fontWeight = '700';
        cgHeader.style.color = '#fbbf24';
        cgHeader.style.marginTop = '0.5rem';
        cgHeader.innerText = 'Ilustrações / CGs (' + unlockedCGs.length + '/' + cgScenes.length + ')';
        grid.appendChild(cgHeader);
        cgScenes.forEach(cg => {
          const isUn = unlockedCGs.includes(cg.id);
          const card = document.createElement('div');
          card.style.padding = '0.75rem';
          card.style.background = isUn ? '#1e293b' : '#0f172a';
          card.style.border = isUn ? '1px solid #38bdf8' : '1px solid #334155';
          card.style.borderRadius = '0.65rem';
          card.innerText = isUn ? (cg.cgTitle || cg.title) : '??? CG Bloqueada';
          grid.appendChild(card);
        });
      }
      openModal('modal-endings');
    }

    function openSettingsModal() {
      openModal('modal-settings');
    }

    function updateSettings() {
      textSpeed = parseInt(document.getElementById('setting-text-speed').value);
      bgmVolume = parseInt(document.getElementById('setting-bgm-volume').value) / 100;
      sfxVolume = parseInt(document.getElementById('setting-sfx-volume').value) / 100;
      if (bgmGain && audioCtx) bgmGain.gain.setValueAtTime(bgmVolume, audioCtx.currentTime);
      if (sfxGain && audioCtx) sfxGain.gain.setValueAtTime(sfxVolume, audioCtx.currentTime);
      if (customAudio) customAudio.volume = bgmVolume;
    }

    function openSavesModal(mode) {
      document.getElementById('saves-modal-title').innerText = mode === 'save' ? 'Salvar Progresso' : 'Carregar Jogo';
      const list = document.getElementById('save-slots-list');
      list.innerHTML = '';

      for (let i = 1; i <= 3; i++) {
        const key = 'vn_save_' + PROJECT.id + '_slot_' + i;
        let data = null;
        try { data = JSON.parse(localStorage.getItem(key)); } catch(e) {}

        const row = document.createElement('div');
        row.style.display = 'flex';
        row.style.alignItems = 'center';
        row.style.justifyContent = 'space-between';
        row.style.gap = '0.5rem';
        row.style.padding = '0.85rem';
        row.style.background = '#1e293b';
        row.style.borderRadius = '0.5rem';

        const info = document.createElement('div');
        info.innerHTML = '<b>Slot ' + i + ':</b> ' + (data ? escapeHtml(data.sceneTitle || 'Cena') + ' <span style="font-size:0.75rem; color:#94a3b8;">(' + new Date(data.timestamp).toLocaleDateString() + ')</span>' : '<span style="color:#64748b;">(Vazio)</span>');

        const actions = document.createElement('div');
        actions.style.display = 'flex';
        actions.style.gap = '0.4rem';

        const btn = document.createElement('button');
        btn.className = 'btn-icon';
        btn.innerText = mode === 'save' ? 'Salvar' : 'Carregar';
        if (mode !== 'save' && !data) btn.disabled = true;
        btn.onclick = () => {
          if (mode === 'save') {
            const curSc = (PROJECT.scenes || []).find(s => s.id === currentSceneId);
            const saveObj = {
              sceneId: currentSceneId,
              sceneTitle: (curSc && curSc.title) || 'Cena',
              dialogueIndex: dialogueIndex,
              variables: variables,
              inventory: inventory,
              triggeredHotspots: triggeredHotspots.slice(),
              history: dialogueHistory.slice(),
              difficulty: currentDifficulty,
              timestamp: Date.now()
            };
            try {
              localStorage.setItem(key, JSON.stringify(saveObj));
              showToast('Progresso salvo no Slot ' + i);
            } catch(e) {
              showToast('Erro ao salvar no navegador (limite de espaço).');
            }
            closeModal('modal-saves');
            playSfx('choice');
          } else if (data) {
            skipDialogueSideEffects = true;
            variables = data.variables || {};
            inventory = data.inventory || [];
            triggeredHotspots = data.triggeredHotspots || [];
            dialogueHistory = data.history || [];
            rollbackStack = [];
            isChoicesOpen = false;
            combiningSourceItemId = null;
            updateRollbackButton();
            currentSceneId = data.sceneId;
            dialogueIndex = data.dialogueIndex || 0;
            if (data.difficulty) {
              currentDifficulty = data.difficulty;
              applyDifficulty();
            }
            const choicesCont = document.getElementById('choices-container');
            if (choicesCont) choicesCont.style.display = 'none';
            const nvlChoicesCont = document.getElementById('nvl-choices-container');
            if (nvlChoicesCont) nvlChoicesCont.style.display = 'none';
            const obsBox = document.getElementById('pac-observation-box');
            if (obsBox) { obsBox.style.display = 'none'; obsBox.innerHTML = ''; }
            document.getElementById('title-screen').style.display = 'none';
            document.getElementById('ending-screen').style.display = 'none';
            closeModal('modal-saves');
            updateInventoryFooter();
            const targetSc = (PROJECT.scenes || []).find(s => s.id === currentSceneId) || PROJECT.scenes[0];
            renderSceneVisuals(targetSc, false);
            renderDialogue();
            playSfx('choice');
          }
        };
        actions.appendChild(btn);

        if (data) {
          const delBtn = document.createElement('button');
          delBtn.className = 'btn-icon';
          delBtn.innerText = '✕';
          delBtn.title = 'Apagar Slot';
          delBtn.onclick = () => {
            try { localStorage.removeItem(key); } catch(e) {}
            openSavesModal(mode);
          };
          actions.appendChild(delBtn);
        }

        row.appendChild(info);
        row.appendChild(actions);
        list.appendChild(row);
      }
      openModal('modal-saves');
    }

    function openMenuModal() {
      openSavesModal('save');
    }

    // Inventory & Footer Helpers
    function showToast(msg) {
      const toast = document.getElementById('floating-toast');
      if (!toast) return;
      toast.innerText = msg;
      toast.style.display = 'block';
      toast.style.opacity = '1';
      clearTimeout(window.__toastTimer);
      window.__toastTimer = setTimeout(() => {
        toast.style.opacity = '0';
        setTimeout(() => { toast.style.display = 'none'; }, 300);
      }, 3200);
    }

    function toggleFooterCollapse() {
      isFooterCollapsed = !isFooterCollapsed;
      const stage = document.getElementById('vn-stage');
      const btn = document.getElementById('btn-toggle-footer');
      if (isFooterCollapsed) {
        stage.classList.add('hud-collapsed');
        if (btn) btn.innerText = '▲';
      } else {
        stage.classList.remove('hud-collapsed');
        if (btn) btn.innerText = '▼';
      }
    }

    function refreshInteractiveViews() {
      updateInventoryFooter();
      const attrModal = document.getElementById('modal-attributes');
      if (attrModal && attrModal.style.display !== 'none') {
        renderAttributesModalList();
      }
      const scene = PROJECT.scenes.find(s => s.id === currentSceneId);
      if (scene && isChoicesOpen && scene.choices && scene.choices.length > 0) {
        if (scene.dialogueMode === 'nvl') {
          const nvlChoices = document.getElementById('nvl-choices-container');
          if (nvlChoices) renderChoices(scene.choices, nvlChoices);
        } else {
          renderChoices(scene.choices, document.getElementById('choices-container'));
        }
      }
    }

    function updateInventoryFooter() {
      // 1. Pinned variables (must honor BOTH showInFooter !== false AND visibleToPlayer !== false)
      const pinnedCont = document.getElementById('pinned-attributes-list');
      if (pinnedCont) {
        pinnedCont.innerHTML = '';
        const vars = (PROJECT.variables || []).filter(isVarShownInFooter);
        vars.forEach(v => {
          const val = variables[v.key] ?? v.initialValue;
          const chip = document.createElement('div');
          chip.className = 'attr-chip';
          chip.innerHTML = '<span>' + escapeHtml(v.name) + ':</span> <span class="attr-chip-val">' + val + '</span>';
          pinnedCont.appendChild(chip);
        });
      }

      // 2. Inventory Items
      const itemsCont = document.getElementById('inventory-items-list');
      const badge = document.getElementById('backpack-count-badge');
      if (badge) badge.innerText = inventory.length;

      if (itemsCont) {
        itemsCont.innerHTML = '';
        if (inventory.length === 0) {
          itemsCont.innerHTML = '<span class="inv-empty-msg">Mochila vazia</span>';
        } else {
          const displayItems = inventory.slice(0, 4);
          displayItems.forEach(id => {
            const item = (PROJECT.items || []).find(i => i.id === id);
            if (!item) return;
            const slot = document.createElement('div');
            slot.className = 'inv-slot';
            slot.title = item.name + ' · Clique para inspecionar/usar ou arraste sobre outro item para fundir!';
            slot.draggable = true;

            const iconHtml = item.imageUrl
              ? '<img src="' + escapeHtml(item.imageUrl) + '" style="width:16px; height:16px; object-fit:contain;" />'
              : '<span>📦</span>';

            slot.innerHTML = iconHtml + ' <span>' + escapeHtml(item.name) + '</span>';

            // Drag and drop events for item fusion
            slot.ondragstart = (e) => {
              e.dataTransfer.setData('text/plain', item.id);
            };
            slot.ondragover = (e) => {
              e.preventDefault();
              slot.style.borderColor = '#34d399';
              slot.style.transform = 'scale(1.05)';
            };
            slot.ondragleave = () => {
              slot.style.borderColor = '';
              slot.style.transform = '';
            };
            slot.ondrop = (e) => {
              e.preventDefault();
              slot.style.borderColor = '';
              slot.style.transform = '';
              const draggedId = e.dataTransfer.getData('text/plain');
              tryFuseItems(draggedId, item.id);
            };

            slot.onclick = (e) => {
              e.stopPropagation();
              inspectItem(item.id);
            };
            itemsCont.appendChild(slot);
          });
          if (inventory.length > 4) {
            const more = document.createElement('div');
            more.className = 'inv-slot';
            more.innerText = '+' + (inventory.length - 4) + ' mais';
            more.onclick = (e) => {
              e.stopPropagation();
              openBackpackModal();
            };
            itemsCont.appendChild(more);
          }
        }
      }
    }

    function hasRecipePair(idA, idB) {
      return (PROJECT.itemRecipes || []).some(r =>
        (r.itemAId === idA && r.itemBId === idB) || (r.itemAId === idB && r.itemBId === idA)
      );
    }

    // Try item fusion (Item A + Item B = Item C)
    function tryFuseItems(idA, idB) {
      if (!idA || !idB || idA === idB) return;
      const recipes = PROJECT.itemRecipes || [];
      const recipe = recipes.find(r => (r.itemAId === idA && r.itemBId === idB) || (r.itemAId === idB && r.itemBId === idA));
      const itemA = (PROJECT.items || []).find(i => i.id === idA);
      const itemB = (PROJECT.items || []).find(i => i.id === idB);

      if (recipe) {
        playSfx('choice');
        if (recipe.consumeIngredients !== false) {
          inventory = inventory.filter(id => id !== idA && id !== idB);
        }
        if (!inventory.includes(recipe.resultItemId)) {
          inventory.push(recipe.resultItemId);
        }
        const resItem = (PROJECT.items || []).find(i => i.id === recipe.resultItemId);
        const msg = recipe.message || ('✦ Fusão Concluída: ' + (itemA ? itemA.name : idA) + ' + ' + (itemB ? itemB.name : idB) + ' ➔ ' + (resItem ? resItem.name : recipe.resultItemId) + '!');
        showToast(msg);
        combiningSourceItemId = null;
        refreshInteractiveViews();
        if (document.getElementById('modal-backpack').style.display !== 'none') {
          openBackpackModal();
        }
      } else {
        showToast('Estes itens não podem ser combinados.');
      }
    }

    function inspectItem(itemId) {
      const item = (PROJECT.items || []).find(i => i.id === itemId);
      if (!item) return;
      selectedInspectItemId = item.id;
      document.getElementById('inspect-item-name').innerText = item.name;
      document.getElementById('inspect-item-category').innerText = (item.category || 'Item').toUpperCase();
      document.getElementById('inspect-item-desc').innerText = item.description || 'Sem descrição detalhada.';

      const iconEl = document.getElementById('inspect-item-icon');
      if (item.imageUrl) {
        iconEl.innerHTML = '<img src="' + escapeHtml(item.imageUrl) + '" style="width:72px; height:72px; object-fit:contain; filter: drop-shadow(0 4px 10px rgba(0,0,0,0.6)); margin:0 auto;" />';
      } else {
        iconEl.innerText = '📦';
      }

      const effectsBox = document.getElementById('inspect-item-effects');
      const visibleEffectsEntries = Object.entries(item.variableEffectsOnUse || {}).filter(([k]) => {
        const vDef = (PROJECT.variables || []).find(v => v.key === k);
        return !vDef || isVarVisibleToPlayer(vDef);
      });
      if (visibleEffectsEntries.length > 0) {
        const txt = visibleEffectsEntries.map(([k, d]) => {
          const vDef = (PROJECT.variables || []).find(v => v.key === k);
          return (vDef ? vDef.name : k) + ' (' + (d > 0 ? '+' + d : d) + ')';
        }).join(', ');
        effectsBox.innerText = 'Efeito ao usar: ' + txt;
        effectsBox.style.display = 'block';
      } else {
        effectsBox.style.display = 'none';
      }

      const useBtn = document.getElementById('btn-use-item');
      if (item.usable) {
        useBtn.style.display = 'inline-block';
        useBtn.innerText = item.consumeOnUse ? 'Usar (Consumível)' : 'Usar Item';
      } else {
        useBtn.style.display = 'none';
      }

      const combineBtn = document.getElementById('btn-combine-item');
      if (combineBtn) {
        combineBtn.style.display = inventory.length > 1 ? 'inline-flex' : 'none';
      }

      openModal('modal-item-inspect');
    }

    function startCombineFromInspect() {
      if (!selectedInspectItemId) return;
      combiningSourceItemId = selectedInspectItemId;
      closeModal('modal-item-inspect');
      openBackpackModal();
    }

    function cancelBackpackCombine() {
      combiningSourceItemId = null;
      openBackpackModal();
    }

    function closeBackpackModal() {
      combiningSourceItemId = null;
      closeModal('modal-backpack');
    }

    function useSelectedItem() {
      if (!selectedInspectItemId) return;
      const item = (PROJECT.items || []).find(i => i.id === selectedInspectItemId);
      if (!item || !item.usable) return;

      playSfx('choice');

      if (item.variableEffectsOnUse) {
        Object.entries(item.variableEffectsOnUse).forEach(([k, d]) => {
          variables[k] = (variables[k] ?? 0) + d;
        });
      }

      if (item.consumeOnUse) {
        inventory = inventory.filter(id => id !== item.id);
      }

      closeModal('modal-item-inspect');
      refreshInteractiveViews();
      showToast(item.useMessage || 'Você utilizou ' + item.name + '!');
    }

    function openBackpackModal() {
      const grid = document.getElementById('backpack-grid');
      if (!grid) return;
      grid.innerHTML = '';

      const banner = document.getElementById('backpack-combine-banner');
      const bannerLabel = document.getElementById('backpack-combine-label');
      const sourceItem = combiningSourceItemId ? (PROJECT.items || []).find(i => i.id === combiningSourceItemId) : null;
      if (banner && bannerLabel) {
        if (sourceItem && inventory.includes(sourceItem.id)) {
          banner.style.display = 'flex';
          bannerLabel.innerText = 'Selecione outro item para combinar com "' + sourceItem.name + '"';
        } else {
          combiningSourceItemId = null;
          banner.style.display = 'none';
        }
      }

      if (inventory.length === 0) {
        grid.innerHTML = '<div style="color: #64748b; text-align: center; grid-column: 1/-1; padding: 2rem;">Sua mochila está vazia no momento.</div>';
      } else {
        inventory.forEach(id => {
          const item = (PROJECT.items || []).find(i => i.id === id);
          if (!item) return;
          const isSource = combiningSourceItemId === item.id;
          const isCandidate = Boolean(combiningSourceItemId && !isSource && hasRecipePair(combiningSourceItemId, item.id));

          const card = document.createElement('div');
          card.style.background = isSource ? 'rgba(245, 158, 11, 0.2)' : isCandidate ? 'rgba(6, 78, 59, 0.7)' : '#1e293b';
          card.style.border = isSource ? '2px solid #f59e0b' : isCandidate ? '2px solid #34d399' : '1px solid #334155';
          card.style.borderRadius = '0.75rem';
          card.style.padding = '0.75rem';
          card.style.cursor = combiningSourceItemId ? 'pointer' : 'grab';
          card.style.display = 'flex';
          card.style.alignItems = 'center';
          card.style.gap = '0.75rem';
          card.draggable = !combiningSourceItemId;

          const graphicEl = item.imageUrl
            ? '<img src="' + escapeHtml(item.imageUrl) + '" style="width:36px; height:36px; object-fit:contain;" />'
            : '<div style="font-size: 1.5rem;">📦</div>';

          const badgeHtml = isCandidate ? '<span style="display:inline-block; margin-top:0.2rem; font-size:0.65rem; font-weight:800; color:#020617; background:#34d399; padding:0.1rem 0.4rem; border-radius:9999px;">COMBINÁVEL!</span>' : '';
          card.innerHTML = graphicEl + '<div style="min-width:0; flex:1;"><div style="font-weight: 700; color: #fff; font-size: 0.85rem;">' + escapeHtml(item.name) + '</div><div style="font-size: 0.75rem; color: #94a3b8;">' + escapeHtml(item.category || 'Geral') + '</div>' + badgeHtml + '</div>';

          card.ondragstart = (e) => {
            e.dataTransfer.setData('text/plain', item.id);
          };
          card.ondragover = (e) => {
            e.preventDefault();
            card.style.borderColor = '#34d399';
            card.style.background = '#064e3b';
          };
          card.ondragleave = () => {
            card.style.borderColor = '#334155';
            card.style.background = '#1e293b';
          };
          card.ondrop = (e) => {
            e.preventDefault();
            card.style.borderColor = '#334155';
            card.style.background = '#1e293b';
            const draggedId = e.dataTransfer.getData('text/plain');
            tryFuseItems(draggedId, item.id);
          };

          card.onclick = () => {
            if (combiningSourceItemId) {
              if (combiningSourceItemId === item.id) return;
              tryFuseItems(combiningSourceItemId, item.id);
            } else {
              closeModal('modal-backpack');
              inspectItem(item.id);
            }
          };
          grid.appendChild(card);
        });
      }

      openModal('modal-backpack');
    }

    function escapeHtml(str) {
      if (!str) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
    }

    function resolveAssetUrl(url) {
      if (!url) return DEFAULT_BG_FALLBACK || '';
      if (PRESET_ASSET_URLS[url]) {
        const mapped = PRESET_ASSET_URLS[url];
        return mapped.startsWith('/') ? mapped.substring(1) : mapped;
      }
      if (url.startsWith('data:') || url.startsWith('http://') || url.startsWith('https://')) return url;
      if (url.startsWith('/')) {
        return url.substring(1);
      }
      return url;
    }

    // Studio Intro Presentation Engine
    let studioIntroCompleted = false;
    let studioIntroFallbackTimer = null;

    function finishStudioIntro() {
      if (studioIntroCompleted) return;
      studioIntroCompleted = true;
      if (studioIntroFallbackTimer) clearTimeout(studioIntroFallbackTimer);
      const video = document.getElementById('studio-intro-video');
      if (video) video.pause();

      const introEl = document.getElementById('studio-intro');
      if (introEl) {
        introEl.style.opacity = '0';
        introEl.style.pointerEvents = 'none';
        setTimeout(() => {
          introEl.style.display = 'none';
          // Start Title Screen BGM
          if (PROJECT.titleScreen?.bgmTheme && !currentBgmInterval && !customAudio) {
            playBgm(PROJECT.titleScreen.bgmTheme);
          }
        }, 600);
      }
    }

    function runStudioIntroFallback() {
      const vid = document.getElementById('studio-intro-video');
      if (vid) {
        vid.pause();
        vid.style.display = 'none';
      }
      const fb = document.getElementById('studio-intro-fallback');
      if (fb) fb.style.display = 'flex';

      try { playSfx('dramatic'); } catch(e) {}

      const duration = (PROJECT.titleScreen?.studioIntro?.fallbackDuration) || 3800;
      const start = Date.now();
      const pBar = document.getElementById('studio-progress');
      const pInterval = setInterval(() => {
        const elapsed = Date.now() - start;
        const pct = Math.min(100, (elapsed / duration) * 100);
        if (pBar) pBar.style.width = pct + '%';
        if (pct >= 100) clearInterval(pInterval);
      }, 50);

      studioIntroFallbackTimer = setTimeout(() => {
        finishStudioIntro();
      }, duration);
    }

    function replayStudioIntro() {
      stopBgm();
      studioIntroCompleted = false;
      const introEl = document.getElementById('studio-intro');
      if (introEl) {
        introEl.style.display = 'flex';
        introEl.style.pointerEvents = 'auto';
        introEl.style.opacity = '1';
      }
      startStudioIntro();
    }

    function startStudioIntro() {
      const introConf = PROJECT.titleScreen?.studioIntro;
      if (introConf && introConf.enabled === false) {
        const introEl = document.getElementById('studio-intro');
        if (introEl) introEl.style.display = 'none';
        studioIntroCompleted = true;
        return;
      }

      const video = document.getElementById('studio-intro-video');
      const videoSrc = resolveAssetUrl(introConf?.videoUrl || '/assets/aistudio/abrain-presentation_a83c4ce6.mp4');

      if (!video) {
        runStudioIntroFallback();
        return;
      }

      video.style.display = 'block';
      const fb = document.getElementById('studio-intro-fallback');
      if (fb) fb.style.display = 'none';

      video.src = videoSrc;
      video.onended = () => finishStudioIntro();
      video.onerror = () => runStudioIntroFallback();

      window.addEventListener('keydown', (e) => {
        if (!studioIntroCompleted && (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape')) {
          e.preventDefault();
          finishStudioIntro();
        }
      });

      const timeoutCheck = setTimeout(() => {
        if (!studioIntroCompleted && video.paused) {
          runStudioIntroFallback();
        }
      }, 6500);

      video.muted = true;
      video.play().then(() => {
        clearTimeout(timeoutCheck);
        // Attempt unmuting if allowed
        setTimeout(() => {
          try { video.muted = false; } catch(e) { video.muted = true; }
        }, 200);
      }).catch(() => {
        clearTimeout(timeoutCheck);
        runStudioIntroFallback();
      });
    }

    // Booting the game
    window.addEventListener('DOMContentLoaded', () => {
      YT.init();
      applyDifficulty();
      if (PROJECT.settings && PROJECT.settings.showInventoryFooter === false) {
        const stageEl = document.getElementById('vn-stage');
        if (stageEl) stageEl.classList.add('hud-hidden-footer');
      }
      // Apply initial title background
      const titleScreen = document.getElementById('title-screen');
      if (PROJECT.titleScreen?.background) {
        titleScreen.style.backgroundImage = 'url("' + resolveAssetUrl(PROJECT.titleScreen.background) + '")';
      }

      // Launch Studio Intro presentation before title screen
      startStudioIntro();

      // Keyboard shortcuts (Space/Enter advance, ArrowLeft/PageUp rollback)
      window.addEventListener('keydown', (e) => {
        if (!studioIntroCompleted) return;
        const titleEl = document.getElementById('title-screen');
        if (titleEl && titleEl.style.display !== 'none') return;
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          handleDialogueClick();
        } else if (e.code === 'ArrowLeft' || e.code === 'PageUp') {
          e.preventDefault();
          rollbackStep();
        }
      });

      // Wheel-up rollback on dialogue HUD
      const dh = document.getElementById('dialogue-hud');
      if (dh) {
        dh.addEventListener('wheel', (e) => {
          if (e.deltaY < -25 && rollbackStack.length > 0) rollbackStep();
        });
      }

      // Audio unlock on user interaction
      window.addEventListener('click', () => {
        initAudio();
        if (studioIntroCompleted && PROJECT.titleScreen?.bgmTheme && !currentBgmInterval && !customAudio) {
          playBgm(PROJECT.titleScreen.bgmTheme);
        }
      }, { once: true });
    });
  </script>
</body>
</html>`;
}

function escapeHtml(str: string): string {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function sanitizeBatchTitle(title: string): string {
  return String(title || 'VN Studio Game').replace(/[\r\n&|<>^%"]/g, ' ').trim() || 'VN Studio Game';
}

async function bundleMediaAssets(
  zip: JSZip,
  project: VNProject,
  targetSubdirPrefix: string = ''
): Promise<void> {
  const audit = auditProjectPortability(project);
  const pathsToBundle = new Set<string>(audit.localAssetsToBundle);
  if (project.titleScreen?.studioIntro?.enabled !== false) {
    const vid = project.titleScreen?.studioIntro?.videoUrl || DEFAULT_STUDIO_INTRO_VIDEO;
    if (isLocalRelativeAssetPath(vid)) {
      pathsToBundle.add(vid.startsWith('/') ? vid : `/${vid}`);
    }
  }

  for (const rawPath of pathsToBundle) {
    try {
      const res = await fetch(rawPath);
      if (res.ok) {
        const blob = await res.blob();
        const cleanPath = rawPath.startsWith('/') ? rawPath.substring(1) : rawPath;
        zip.file(cleanPath, blob);
        if (targetSubdirPrefix) {
          zip.file(`${targetSubdirPrefix}${cleanPath}`, blob);
        }
      }
    } catch (err) {
      console.warn(`Could not bundle media "${rawPath}" into zip:`, err);
    }
  }
}

/**
 * 1. Export for PC Local Installer / Offline Desktop Package
 * Generates:
 * - jogo_offline.html (single-click offline runner)
 * - iniciar_jogo_windows.bat (launches in app mode)
 * - iniciar_jogo_mac_linux.sh (cross-platform shell runner)
 * - instalar_atalho_windows.bat (creates desktop shortcut)
 * - LEIA-ME_INSTALACAO.txt (clear instructions in Portuguese)
 * - scaffold-electron/ (Full Electron wrapper ready to build .exe via electron-builder)
 */
export async function exportForLocalPc(project: VNProject): Promise<Blob> {
  const zip = new JSZip();
  const slug = sanitizeProjectSlug(project.title);
  const safeBatchTitle = sanitizeBatchTitle(project.title);
  const standaloneHtml = generateStandaloneGameHtml(project, 'desktop');

  // Bundle all local media dependencies (images, character expressions, audio, intro video)
  await bundleMediaAssets(zip, project, 'scaffold-electron/src/');

  // Main standalone offline playable file
  zip.file(`${slug}_offline.html`, standaloneHtml);
  zip.file('index.html', standaloneHtml);

  // Windows Launcher Script (.bat)
  const winBat = `@echo off
chcp 65001 > nul
title Iniciando ${safeBatchTitle}...
echo ========================================================
echo   VN Studio - Executável Local do Jogo
echo   Iniciando: ${safeBatchTitle}
echo ========================================================
echo.

:: Tenta abrir em modo Janela de Aplicativo (Edge ou Chrome)
start msedge --app="%~dp0index.html" 2>nul
if %errorlevel% equ 0 goto final

start chrome --app="%~dp0index.html" 2>nul
if %errorlevel% equ 0 goto final

:: Fallback para navegador padrao offline
start "" "%~dp0index.html"

:final
echo O jogo foi iniciado com sucesso no seu computador!
timeout /t 3 > nul
`;
  zip.file('iniciar_jogo_windows.bat', winBat);

  // Mac / Linux Launcher Script (.sh)
  const unixSh = `#!/usr/bin/env bash
# VN Studio - Inicializador Local para macOS e Linux
DIR="$( cd "$( dirname "\${BASH_SOURCE[0]}" )" >/dev/null 2>&1 && pwd )"
GAME_FILE="$DIR/index.html"

printf '%s\n' ${JSON.stringify(`Iniciando ${project.title}...`)}
if [[ "$OSTYPE" == "darwin"* ]]; then
  open "$GAME_FILE"
else
  xdg-open "$GAME_FILE" 2>/dev/null || sensible-browser "$GAME_FILE" 2>/dev/null || x-www-browser "$GAME_FILE" 2>/dev/null
fi
`;
  zip.file('iniciar_jogo_mac_linux.sh', unixSh);

  // Windows Desktop Shortcut Installer (.bat)
  const shortcutInstaller = `@echo off
chcp 65001 > nul
title Instalando Atalho de ${safeBatchTitle}...
echo ========================================================
echo   Instalador de Atalho na Area de Trabalho
echo   Jogo: ${safeBatchTitle}
echo ========================================================
echo.

set SCRIPT_DIR=%~dp0
set TARGET_FILE=%SCRIPT_DIR%iniciar_jogo_windows.bat
set SHORTCUT_NAME=${slug}.lnk
set VBS_SCRIPT=%TEMP%\\CreateShortcut_%RANDOM%.vbs

echo Set oWS = WScript.CreateObject("WScript.Shell") > "%VBS_SCRIPT%"
echo sLinkFile = oWS.SpecialFolders("Desktop") ^& "\\%SHORTCUT_NAME%" >> "%VBS_SCRIPT%"
echo Set oLink = oWS.CreateShortcut(sLinkFile) >> "%VBS_SCRIPT%"
echo oLink.TargetPath = "%TARGET_FILE%" >> "%VBS_SCRIPT%"
echo oLink.WorkingDirectory = "%SCRIPT_DIR%" >> "%VBS_SCRIPT%"
echo oLink.Description = "Jogar ${safeBatchTitle}" >> "%VBS_SCRIPT%"
echo oLink.Save >> "%VBS_SCRIPT%"

cscript /nologo "%VBS_SCRIPT%"
del "%VBS_SCRIPT%" 2>nul

echo [SUCESSO] Atalho criado na sua Area de Trabalho!
echo Agora voce pode clicar duas vezes no icone da sua Area de Trabalho para jogar.
echo.
pause
`;
  zip.file('instalar_atalho_windows.bat', shortcutInstaller);

  // User Instructions (LEIA-ME)
  const readme = `========================================================
  ${project.title.toUpperCase()}
  Visual Novel desenvolvida com VN Studio
  Versão: ${project.version || '1.0.0'}
========================================================

COMO JOGAR NO SEU COMPUTADOR (100% OFFLINE):

OPÇÃO 1 (Recomendada no Windows):
- Dê um duplo-clique no arquivo "iniciar_jogo_windows.bat".
- O jogo abrirá imediatamente em modo tela cheia/janela dedicada.

OPÇÃO 2 (Criar Atalho na Área de Trabalho):
- Dê um duplo-clique em "instalar_atalho_windows.bat".
- Um ícone direto será criado no seu Desktop!

OPÇÃO 3 (macOS / Linux):
- Abra o terminal na pasta e execute: bash iniciar_jogo_mac_linux.sh
  ou simplesmente dê um duplo clique no arquivo "index.html".

OPÇÃO 4 (Qualquer Computador):
- Abra o arquivo "${slug}_offline.html" em qualquer navegador web (Edge, Chrome, Firefox, Opera, Safari).
- Não precisa de conexão com a internet! Todos os sons, imagens e roteiro já estão integrados.

--------------------------------------------------------
ESPECIFICAÇÕES TÉCNICAS:
- Plataforma: Executável HTML5 Standalone / Desktop
- Persistência: Salvamento automático e manual em LocalStorage
- Áudio: Sintetizador Web Audio API procedural integrado
- Criador: ${project.author || 'Autor da VN'}
========================================================
`;
  zip.file('LEIA-ME_INSTALACAO.txt', readme);

  // Scaffold Electron for Desktop Binaries
  const electronPkg = {
    name: slug,
    version: project.version || '1.0.0',
    description: project.description || `Visual Novel ${project.title}`,
    main: 'main.js',
    author: project.author || 'VN Studio Creator',
    scripts: {
      start: 'electron .',
      'build:win': 'electron-builder --win portable',
      'build:installer': 'electron-builder --win nsis',
      'build:mac': 'electron-builder --mac',
      'build:linux': 'electron-builder --linux AppImage'
    },
    build: {
      appId: `com.vnstudio.${slug}`,
      productName: project.title,
      directories: {
        output: 'dist_electron'
      },
      win: {
        target: ['portable', 'nsis']
      }
    },
    devDependencies: {
      electron: '^34.0.0',
      'electron-builder': '^25.1.8'
    }
  };
  zip.file('scaffold-electron/package.json', JSON.stringify(electronPkg, null, 2));

  const electronMain = `const { app, BrowserWindow, Menu } = require('electron');
const path = require('path');

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 960,
    minHeight: 540,
    backgroundColor: '#020617',
    title: ${JSON.stringify(project.title || 'VN Studio Game')},
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, 'index.html'));
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
`;
  zip.file('scaffold-electron/main.js', electronMain);
  zip.file('scaffold-electron/index.html', standaloneHtml);

  return await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

/**
 * 2. Export for Indie Web Stores (Itch.io, Click Jogos, Game Jolt, Newgrounds)
 * Complies with strict store guidelines:
 * - index.html in the root of the ZIP
 * - itch.json specifying viewport 1280x720 and responsive scaling
 * - Audio unlocking banner for iframe compliance
 * - Manifest and metadata ready for upload
 */
export async function exportForWebStores(project: VNProject, storeType: 'itch' | 'clickjogos' | 'generic' = 'itch'): Promise<Blob> {
  const zip = new JSZip();
  const slug = sanitizeProjectSlug(project.title);
  const standaloneHtml = generateStandaloneGameHtml(project, 'itch');

  // Bundle all local media dependencies
  await bundleMediaAssets(zip, project);

  // Root index.html (mandatory for Itch.io & Click Jogos web uploads)
  zip.file('index.html', standaloneHtml);

  // Itch.io specific configuration manifest
  const itchJson = {
    title: project.title,
    version: project.version || '1.0.0',
    default_viewport: {
      width: 1280,
      height: 720
    },
    embed: {
      fullscreen: true,
      mobile_friendly: true
    }
  };
  zip.file('itch.json', JSON.stringify(itchJson, null, 2));

  // Web App Manifest
  const manifest = {
    name: project.title,
    short_name: project.title.substring(0, 15),
    start_url: './index.html',
    display: 'fullscreen',
    orientation: 'landscape',
    background_color: '#020617',
    theme_color: project.titleScreen?.themeColor || '#f59e0b',
    description: project.description
  };
  zip.file('manifest.json', JSON.stringify(manifest, null, 2));

  // Store Upload Guide
  const guide = `========================================================
  GUIA DE PUBLICAÇÃO: ITCH.IO & LOJAS DE JOGOS WEB
  Jogo: ${project.title}
========================================================

COMO SUBIR NO ITCH.IO:
1. Acesse https://itch.io e clique em "Create new project".
2. Em "Kind of project", selecione "HTML - You have a ZIP or HTML file that will play in the browser".
3. Em "Uploads", clique em "Upload files" e envie este arquivo ZIP exatamente como foi baixado.
4. Marque a caixa: [x] "This file will be played in the browser".
5. Em "Viewport dimensions", insira:
   - Width: 1280
   - Height: 720
   - Marque [x] "Fullscreen button" e [x] "Mobile friendly".
6. Clique em "Save & View page" e publique seu jogo!

COMO SUBIR NO CLICK JOGOS / PORTAIS INDIE:
- O pacote contém o arquivo "index.html" na raiz do arquivo ZIP, atendendo ao padrão estrito de segurança e carregamento de portais web HTML5.
========================================================
`;
  zip.file('GUIA_PUBLICACAO_LOJAS_WEB.txt', guide);

  return await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

/**
 * 3. Export for YouTube Games (YouTube Playables)
 * Conforms to YouTube Playables technical guidelines:
 * - index.html in root
 * - Integration with ytgame.sdk:
 *   - ytgame.game.firstFrameReady()
 *   - ytgame.game.gameReady()
 *   - ytgame.system.onAudioStateChange()
 *   - ytgame.system.onPause() & onResume()
 * - Responsive viewport for mobile portrait/landscape and desktop
 * - YouTube Playables specification manifest
 */
export async function exportForYouTubePlayables(project: VNProject): Promise<Blob> {
  const zip = new JSZip();
  const slug = sanitizeProjectSlug(project.title);
  const playablesHtml = generateStandaloneGameHtml(project, 'youtube');

  // Bundle all local media dependencies
  await bundleMediaAssets(zip, project);

  // Root index.html with YouTube Playables hooks
  zip.file('index.html', playablesHtml);

  // YouTube Playables manifest specification
  const youtubeManifest = {
    schema_version: '1.0',
    title: project.title,
    version: project.version || '1.0.0',
    orientation: 'any', // Supports both portrait (mobile) and landscape (desktop)
    category: 'Visual Novel / Interactive Story',
    description: project.description || 'Uma emocionante Visual Novel no YouTube Playables.',
    author: project.author || 'VN Studio Creator',
    entry_point: 'index.html',
    sdk_capabilities: {
      audio_lifecycle_sync: true,
      first_frame_ready: true,
      game_ready: true,
      pause_resume_handling: true
    }
  };
  zip.file('youtube-playables.json', JSON.stringify(youtubeManifest, null, 2));

  const ytGuide = `========================================================
  CERTIFICAÇÃO & PUBLICAÇÃO: YOUTUBE PLAYABLES (YOUTUBE GAMES)
  Jogo: ${project.title}
========================================================

REQUISITOS TÉCNICOS ATENDIDOS NESTA BUILD:
1. SDK YouTube Playables integrado no arquivo index.html:
   - Chamada automática de ytgame.game.firstFrameReady() no primeiro render.
   - Chamada de ytgame.game.gameReady() ao iniciar gameplay.
   - Sincronização de estado de áudio (ytgame.system.onAudioStateChange) para pausar quando o app YouTube é mutado.
   - Pausa e Retomada seguras (ytgame.system.onPause e onResume).
2. Sem dependências externas bloqueadas por CORS ou CSP.
3. Responsividade total:
   - Suporta exibição em telas verticais de smartphones e modo widescreen desktop.

COMO SUBIR NO YOUTUBE STUDIO / PLAYABLES PARTNER:
1. Compacte este pacote (ou use o ZIP já gerado com index.html na raiz).
2. Acesse seu painel de parceiro YouTube Playables.
3. Selecione "Submeter Nova Build HTML5".
4. Faça o upload do ZIP e configure as miniaturas recomendadas.
========================================================
`;
  zip.file('GUIA_YOUTUBE_PLAYABLES.txt', ytGuide);

  return await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

/**
 * 4. Export for Steam & Desktop Indie (Steamworks Scaffold)
 * Ready for Steamworks SDK, SteamPipe, and native compilation:
 * - Electron source project
 * - Steam achievements hooks placeholder
 * - Steam Cloud save directories documentation
 * - Packaging scripts for Windows .exe (installer & portable), Mac, and Linux
 */
export async function exportForSteamDesktop(project: VNProject): Promise<Blob> {
  const zip = new JSZip();
  const slug = sanitizeProjectSlug(project.title);
  const standaloneHtml = generateStandaloneGameHtml(project, 'desktop');

  zip.file('src/index.html', standaloneHtml);
  // Materialize and bundle all local media dependencies into src/
  await bundleMediaAssets(zip, project, 'src/');

  // Root package.json for Steam build
  const steamPkg = {
    name: slug,
    productName: project.title,
    version: project.version || '1.0.0',
    description: project.description || `Steam Edition of ${project.title}`,
    main: 'main.js',
    author: project.author || 'VN Studio Creator',
    scripts: {
      start: 'electron .',
      'build:win': 'electron-builder --win portable',
      'build:installer': 'electron-builder --win nsis',
      'build:mac': 'electron-builder --mac',
      'build:linux': 'electron-builder --linux AppImage',
      'build:all': 'electron-builder -wml'
    },
    build: {
      appId: `com.steampowered.${slug}`,
      productName: project.title,
      copyright: `Copyright © ${new Date().getFullYear()} ${project.author || 'VN Studio'}`,
      directories: {
        output: 'steam_dist'
      },
      win: {
        target: [
          { target: 'nsis', arch: ['x64'] },
          { target: 'portable', arch: ['x64'] }
        ]
      },
      mac: {
        category: 'public.app-category.games'
      },
      linux: {
        target: ['AppImage', 'deb'],
        category: 'Game'
      }
    },
    devDependencies: {
      electron: '^34.0.0',
      'electron-builder': '^25.1.8'
    }
  };
  zip.file('package.json', JSON.stringify(steamPkg, null, 2));

  // Electron Main Process with Steam integration readiness
  const electronMain = `const { app, BrowserWindow, Menu, globalShortcut } = require('electron');
const path = require('path');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 960,
    minHeight: 540,
    backgroundColor: '#020617',
    title: ${JSON.stringify(`${project.title || 'VN Studio'} - Steam Edition`)},
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  Menu.setApplicationMenu(null);
  mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  // F11 Fullscreen shortcut
  globalShortcut.register('F11', () => {
    mainWindow.setFullScreen(!mainWindow.isFullScreen());
  });
}

app.whenReady().then(createWindow);

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
`;
  zip.file('main.js', electronMain);

  // Steam Distribution Guide
  const steamGuide = `# Guia de Publicação no Steam (Steamworks)
## Jogo: ${project.title}

### 1. Requisitos para compilar o executável (.exe):
1. Tenha o **Node.js** instalado (v18 ou superior).
2. Abra a pasta deste projeto no terminal.
3. Instale as dependências:
   \`\`\`bash
   npm install
   \`\`\`
4. Para testar o jogo em uma janela nativa:
   \`\`\`bash
   npm start
   \`\`\`
5. Para gerar o instalador e o executável para Windows (.exe):
   \`\`\`bash
   npm run build:win
   # ou para instalador completo:
   npm run build:installer
   \`\`\`
   Os executáveis prontos serão gerados dentro da pasta \`steam_dist/\`!

### 2. Publicação no Steamworks:
- **App ID**: Configure o ID do seu jogo no portal de parceiros Steam.
- **Steam Cloud Saves**: Os saves desta build utilizam o sistema de armazenamento isolado local do Chromium, mapeável facilmente para a nuvem da Valve:
  - Windows: \`%APPDATA%/${slug}\`
- **Dimensões das Artes do Steam**:
  - Header Capsule: 460 x 215 px
  - Small Capsule: 231 x 87 px
  - Main Capsule: 616 x 353 px
  - Hero Graphic: 374 x 448 px
`;
  zip.file('STEAM_DISTRIBUTION_GUIDE.md', steamGuide);

  return await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

/**
 * 5. Export All Builds in a Single Master Super Pack
 */
export async function exportAllPackagesSuperZip(project: VNProject): Promise<Blob> {
  const masterZip = new JSZip();
  const slug = sanitizeProjectSlug(project.title);

  // 1. Single HTML with materialized local assets
  const materialized = await materializeProjectMediaAsDataUris(project);
  const singleHtml = generateStandaloneGameHtml(materialized.project, 'generic', {
    characterExpressions: materialized.characterExpressions,
  });
  masterZip.file(`${slug}_jogo_offline.html`, singleHtml);

  // 2. Local PC Package
  const localBlob = await exportForLocalPc(project);
  masterZip.file(`01_Instalador_PC_Local_${slug}.zip`, localBlob);

  // 3. Web Stores (Itch.io & Click Jogos)
  const itchBlob = await exportForWebStores(project, 'itch');
  masterZip.file(`02_Lojas_Indie_Itch_ClickJogos_${slug}.zip`, itchBlob);

  // 4. YouTube Playables
  const ytBlob = await exportForYouTubePlayables(project);
  masterZip.file(`03_YouTube_Games_Playables_${slug}.zip`, ytBlob);

  // 5. Steam Desktop Scaffold
  const steamBlob = await exportForSteamDesktop(project);
  masterZip.file(`04_Steam_Desktop_Scaffold_${slug}.zip`, steamBlob);

  // Master Readme
  const masterReadme = `========================================================
  SUPER PACOTE DE DISTRIBUIÇÃO COMPLETA: ${project.title.toUpperCase()}
  Visual Novel Studio - Multi-Platform Export Suite
========================================================

Este arquivo contém TODAS as builds necessárias para distribuição global:

1. [${slug}_jogo_offline.html]
   - Arquivo único para jogar direto em 1 clique sem instalar nada.

2. [01_Instalador_PC_Local_${slug}.zip]
   - Instalador local com atalho na Área de Trabalho e inicializadores .bat e .sh.

3. [02_Lojas_Indie_Itch_ClickJogos_${slug}.zip]
   - Pacote ZIP com index.html na raiz e itch.json para subir no Itch.io e Click Jogos.

4. [03_YouTube_Games_Playables_${slug}.zip]
   - Pacote certificado para o YouTube Games (YouTube Playables) com hooks ytgame.sdk.

5. [04_Steam_Desktop_Scaffold_${slug}.zip]
   - Projeto Electron pronto para compilar em binários .exe e publicar na Steam.
========================================================
`;
  masterZip.file('LEIA-ME_DISTRIBUICAO.txt', masterReadme);

  return await masterZip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

/**
 * Triggers a browser download of a generated Blob
 */
export function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Triggers a download of a text/html string
 */
export function triggerTextDownload(content: string, filename: string, mimeType: string = 'text/html'): void {
  const blob = new Blob([content], { type: mimeType });
  triggerFileDownload(blob, filename);
}
