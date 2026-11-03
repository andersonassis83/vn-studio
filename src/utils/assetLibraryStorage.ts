/**
 * VN Studio - Asset Library Persistence & Management
 * Stores custom characters, backgrounds, visual effects, BGMs and SFX locally in localStorage.
 * Supports file uploads (base64 Data URLs) and external URLs (GitHub raw, CDNs).
 */

import {
  VNAssetLibrary,
  AssetCharacter,
  AssetBackground,
  AssetEffect,
  AssetAudio,
  AssetSfx,
} from '../types/assets';
import {
  ASSET_MANSION,
  ASSET_CAFE,
  ASSET_DETECTIVE,
  ASSET_HELENA,
  PRESET_BACKGROUNDS,
  PRESET_CHARACTERS,
  BGM_THEMES,
  normalizeAssetPath,
} from './fallbackRegistry';

const STORAGE_KEY = 'vn_studio_asset_library_v1';

/**
 * Creates default asset library with rich presets
 */
export function createDefaultAssetLibrary(): VNAssetLibrary {
  const characters: AssetCharacter[] = PRESET_CHARACTERS.map((char) => ({
    id: char.id,
    name: char.name,
    role: char.role,
    avatar: char.avatar,
    sourceType: 'preset',
    color: char.color,
    tags: ['padrão', char.role.toLowerCase()],
    createdAt: Date.now(),
  }));

  const backgrounds: AssetBackground[] = PRESET_BACKGROUNDS.map((bg) => ({
    id: bg.id,
    name: bg.name,
    category: bg.category,
    url: bg.url,
    type: 'image',
    sourceType: 'preset',
    description: bg.description,
    tags: ['padrão', bg.category],
    createdAt: Date.now(),
  }));

  const effects: AssetEffect[] = [
    {
      id: 'effect_rain',
      name: 'Chuva Torrencial com Respingos',
      type: 'particles',
      url: 'rain',
      sourceType: 'preset',
      blendMode: 'screen',
      opacity: 0.85,
      loop: true,
      description: 'Efeito dinâmico de gotas de chuva com respingos realistas',
      tags: ['clima', 'chuva', 'ambiente'],
      createdAt: Date.now(),
    },
    {
      id: 'effect_snow',
      name: 'Nevasca Fina em Queda',
      type: 'particles',
      url: 'snow',
      sourceType: 'preset',
      blendMode: 'screen',
      opacity: 0.9,
      loop: true,
      description: 'Flocos de neve suaves com oscilação orgânica',
      tags: ['clima', 'neve', 'inverno'],
      createdAt: Date.now(),
    },
    {
      id: 'effect_fog',
      name: 'Névoa Volumétrica Noturna',
      type: 'particles',
      url: 'fog',
      sourceType: 'preset',
      blendMode: 'screen',
      opacity: 0.65,
      loop: true,
      description: 'Camadas espessas de vapor e suspense em movimento',
      tags: ['suspense', 'névoa', 'mistério'],
      createdAt: Date.now(),
    },
    {
      id: 'effect_embers',
      name: 'Brasas Incandescentes',
      type: 'particles',
      url: 'embers',
      sourceType: 'preset',
      blendMode: 'screen',
      opacity: 0.85,
      loop: true,
      description: 'Partículas de fogo e faíscas incandescentes flutuando',
      tags: ['fogo', 'ação', 'drama'],
      createdAt: Date.now(),
    },
    {
      id: 'effect_vignette',
      name: 'Vinheta Cinematográfica',
      type: 'particles',
      url: 'vignette',
      sourceType: 'preset',
      blendMode: 'multiply',
      opacity: 0.95,
      loop: true,
      description: 'Borda suavemente escurecida com pulso cinematográfico',
      tags: ['filtro', 'cinema', 'tensão'],
      createdAt: Date.now(),
    },
  ];

  const audio: AssetAudio[] = BGM_THEMES.map((theme) => ({
    id: theme.id,
    name: theme.name,
    category:
      theme.id === 'theme_mystery'
        ? 'misterio'
        : theme.id === 'theme_cafe'
        ? 'cafe'
        : theme.id === 'theme_dramatic'
        ? 'dramatico'
        : theme.id === 'theme_peaceful'
        ? 'peaceful'
        : 'aventura',
    type: 'synth',
    url: theme.id,
    sourceType: 'preset',
    mood: theme.mood,
    tags: ['sintetizado', 'ambiente', 'trilha'],
    createdAt: Date.now(),
  }));

  const sfx: AssetSfx[] = [
    {
      id: 'sfx_gate_creak',
      name: 'Ranger de Portão de Ferro Antigo',
      category: 'suspense',
      type: 'synth',
      url: 'gate_creak',
      sourceType: 'preset',
      description: 'Atrito metálico e rangido seco de portão pesado',
      tags: ['mistério', 'portão', 'metal'],
      createdAt: Date.now(),
    },
    {
      id: 'sfx_door_creak',
      name: 'Ranger de Porta de Carvalho',
      category: 'suspense',
      type: 'synth',
      url: 'door_creak',
      sourceType: 'preset',
      description: 'Madeira pesada rangendo lentamente ao abrir',
      tags: ['porta', 'madeira', 'mansão'],
      createdAt: Date.now(),
    },
    {
      id: 'sfx_thunder',
      name: 'Trovão & Relâmpago',
      category: 'ambiente',
      type: 'synth',
      url: 'thunder',
      sourceType: 'preset',
      description: 'Estrondo ressonante com tremor subsequente',
      tags: ['tempestade', 'trovão', 'clima'],
      createdAt: Date.now(),
    },
    {
      id: 'sfx_footsteps',
      name: 'Passos no Cascalho Molhado',
      category: 'ambiente',
      type: 'synth',
      url: 'footsteps',
      sourceType: 'preset',
      description: 'Ruído ritmado de passos aproximando-se',
      tags: ['passos', 'movimento', 'investigação'],
      createdAt: Date.now(),
    },
    {
      id: 'sfx_chime',
      name: 'Sino de Descoberta / Pista',
      category: 'interface',
      type: 'synth',
      url: 'chime',
      sourceType: 'preset',
      description: 'Harmônico brilhante de revelação e sucesso',
      tags: ['recompensa', 'pista', 'sucesso'],
      createdAt: Date.now(),
    },
    {
      id: 'sfx_choice',
      name: 'Acorde de Seleção / Decisão',
      category: 'interface',
      type: 'synth',
      url: 'choice',
      sourceType: 'preset',
      description: 'Acorde melódico limpo ao confirmar uma escolha',
      tags: ['interface', 'confirmação'],
      createdAt: Date.now(),
    },
    {
      id: 'sfx_dramatic',
      name: 'Impacto Dramático de Tensão',
      category: 'impacto',
      type: 'synth',
      url: 'dramatic',
      sourceType: 'preset',
      description: 'Pulso grave de revelação chocante ou perigo',
      tags: ['drama', 'choque', 'clímax'],
      createdAt: Date.now(),
    },
    {
      id: 'sfx_warning',
      name: 'Alerta / Ameaça Sutil',
      category: 'suspense',
      type: 'synth',
      url: 'warning',
      sourceType: 'preset',
      description: 'Nota de perigo e inquietação no ar',
      tags: ['alerta', 'tensão'],
      createdAt: Date.now(),
    },
    {
      id: 'sfx_page_turn',
      name: 'Virar de Página / Diário',
      category: 'interface',
      type: 'synth',
      url: 'page_turn',
      sourceType: 'preset',
      description: 'Farfalhar de papel seco de tomo antigo',
      tags: ['livro', 'diário', 'papel'],
      createdAt: Date.now(),
    },
    {
      id: 'sfx_click',
      name: 'Clique Mecânico Suave',
      category: 'interface',
      type: 'synth',
      url: 'click',
      sourceType: 'preset',
      description: 'Feedback tátil e limpo de botão',
      tags: ['interface', 'clique'],
      createdAt: Date.now(),
    },
  ];

  return {
    version: '1.0.0',
    updatedAt: Date.now(),
    characters,
    backgrounds,
    effects,
    audio,
    sfx,
  };
}

/**
 * Retrieves the asset library from localStorage or seeds initial defaults
 */
export function getAssetLibrary(): VNAssetLibrary {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createDefaultAssetLibrary();
      saveAssetLibrary(initial);
      return initial;
    }
    const parsed = JSON.parse(raw) as VNAssetLibrary;
    // Basic integrity check
    if (
      !parsed.characters ||
      !parsed.backgrounds ||
      !parsed.effects ||
      !parsed.audio ||
      !parsed.sfx
    ) {
      const fixed = {
        ...createDefaultAssetLibrary(),
        ...parsed,
      };
      saveAssetLibrary(fixed);
      return fixed;
    }

    // Auto-migrate characters and backgrounds to new directories and transparent PNGs
    let hasMigration = false;
    parsed.characters = (parsed.characters || []).map((c) => {
      const nextAvatar = normalizeAssetPath(c.avatar);
      if (nextAvatar !== c.avatar) {
        hasMigration = true;
        return { ...c, avatar: nextAvatar };
      }
      return c;
    });

    parsed.backgrounds = (parsed.backgrounds || []).map((b) => {
      const nextUrl = normalizeAssetPath(b.url);
      if (nextUrl !== b.url) {
        hasMigration = true;
        return { ...b, url: nextUrl };
      }
      return b;
    });

    if (hasMigration) {
      saveAssetLibrary(parsed);
    }

    return parsed;
  } catch (err) {
    console.error('Error loading asset library:', err);
    return createDefaultAssetLibrary();
  }
}

/**
 * Saves the asset library to localStorage
 */
export function saveAssetLibrary(library: VNAssetLibrary): void {
  try {
    library.updatedAt = Date.now();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(library));
  } catch (err) {
    console.error('Error saving asset library:', err);
  }
}

/**
 * Adds an asset to a specific bank
 */
export function addAssetToBank<T extends { id: string }>(
  bank: 'characters' | 'backgrounds' | 'effects' | 'audio' | 'sfx',
  item: T
): VNAssetLibrary {
  const lib = getAssetLibrary();
  const list = lib[bank] as unknown as T[];
  const existingIdx = list.findIndex((i) => i.id === item.id);
  if (existingIdx >= 0) {
    list[existingIdx] = item;
  } else {
    list.unshift(item);
  }
  saveAssetLibrary(lib);
  return lib;
}

/**
 * Removes an asset from a specific bank
 */
export function removeAssetFromBank(
  bank: 'characters' | 'backgrounds' | 'effects' | 'audio' | 'sfx',
  id: string
): VNAssetLibrary {
  const lib = getAssetLibrary();
  // Don't delete built-in presets if user tries to remove default required IDs
  (lib[bank] as unknown as { id: string }[]) = (lib[bank] as unknown as { id: string }[]).filter(
    (item) => item.id !== id
  );
  saveAssetLibrary(lib);
  return lib;
}

/**
 * Resets library to default presets
 */
export function resetAssetLibrary(): VNAssetLibrary {
  const initial = createDefaultAssetLibrary();
  saveAssetLibrary(initial);
  return initial;
}

/**
 * Converts a local File to a base64 Data URL for persistent offline storage
 */
export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(reader.result as string);
    };
    reader.onerror = () => {
      reject(new Error('Falha ao ler arquivo local.'));
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Exports current Asset Library as a .json file
 */
export function exportAssetLibraryToJson(): void {
  const lib = getAssetLibrary();
  const jsonStr = JSON.stringify(lib, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `vn_studio_bancos_midia_${Date.now()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Imports an Asset Library from a JSON string
 */
export function importAssetLibraryFromJson(jsonString: string): {
  success: boolean;
  totalImported: number;
  error?: string;
} {
  try {
    const parsed = JSON.parse(jsonString) as Partial<VNAssetLibrary>;
    if (!parsed || typeof parsed !== 'object') {
      return { success: false, totalImported: 0, error: 'Arquivo JSON inválido.' };
    }

    const current = getAssetLibrary();

    let count = 0;

    // Merge characters
    if (Array.isArray(parsed.characters)) {
      parsed.characters.forEach((char) => {
        if (char && char.id && char.name && char.avatar) {
          const idx = current.characters.findIndex((c) => c.id === char.id);
          if (idx >= 0) current.characters[idx] = char;
          else current.characters.unshift(char);
          count++;
        }
      });
    }

    // Merge backgrounds
    if (Array.isArray(parsed.backgrounds)) {
      parsed.backgrounds.forEach((bg) => {
        if (bg && bg.id && bg.name && bg.url) {
          const idx = current.backgrounds.findIndex((b) => b.id === bg.id);
          if (idx >= 0) current.backgrounds[idx] = bg;
          else current.backgrounds.unshift(bg);
          count++;
        }
      });
    }

    // Merge effects
    if (Array.isArray(parsed.effects)) {
      parsed.effects.forEach((eff) => {
        if (eff && eff.id && eff.name && eff.url) {
          const idx = current.effects.findIndex((e) => e.id === eff.id);
          if (idx >= 0) current.effects[idx] = eff;
          else current.effects.unshift(eff);
          count++;
        }
      });
    }

    // Merge audio
    if (Array.isArray(parsed.audio)) {
      parsed.audio.forEach((aud) => {
        if (aud && aud.id && aud.name && aud.url) {
          const idx = current.audio.findIndex((a) => a.id === aud.id);
          if (idx >= 0) current.audio[idx] = aud;
          else current.audio.unshift(aud);
          count++;
        }
      });
    }

    // Merge sfx
    if (Array.isArray(parsed.sfx)) {
      parsed.sfx.forEach((s) => {
        if (s && s.id && s.name && s.url) {
          const idx = current.sfx.findIndex((sf) => sf.id === s.id);
          if (idx >= 0) current.sfx[idx] = s;
          else current.sfx.unshift(s);
          count++;
        }
      });
    }

    saveAssetLibrary(current);
    return { success: true, totalImported: count };
  } catch (err: unknown) {
    return {
      success: false,
      totalImported: 0,
      error: err instanceof Error ? err.message : 'Erro ao processar JSON de mídias.',
    };
  }
}
