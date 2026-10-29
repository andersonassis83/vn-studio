/**
 * VN Studio - Asset Library & Media Banks Type Definitions
 * Supports characters, backgrounds, visual effects/alpha layers, BGM audio, and SFX.
 * Consumable locally (PC upload / base64) or via external repositories (GitHub raw, CDN, direct URLs).
 */

export type AssetSourceType = 'preset' | 'local' | 'external';

export interface AssetCharacter {
  id: string;
  name: string;
  role: string;
  avatar: string; // Base64 data URL, local path, or external URL / GitHub raw link
  sourceType: AssetSourceType;
  color: string;
  expressions?: {
    neutral?: string;
    happy?: string;
    serious?: string;
    shocked?: string;
    sad?: string;
    blush?: string;
  };
  tags: string[];
  createdAt: number;
}

export interface AssetBackground {
  id: string;
  name: string;
  category: 'misterio' | 'cotidiano' | 'fantasia' | 'scifi' | 'ambiente' | 'personalizado';
  url: string; // Base64 data URL, SVG data URI, or external URL / GitHub raw link
  type: 'image' | 'video' | 'gif';
  sourceType: AssetSourceType;
  description?: string;
  tags: string[];
  createdAt: number;
}

export interface AssetEffect {
  id: string;
  name: string;
  type: 'particles' | 'gif' | 'image' | 'video';
  url: string; // Preset particle effect ('rain', 'snow', 'fog', 'embers', 'vignette') or transparent image/gif/video URL
  sourceType: AssetSourceType;
  blendMode: 'normal' | 'screen' | 'overlay' | 'multiply' | 'soft-light';
  opacity: number;
  loop: boolean;
  description?: string;
  tags: string[];
  createdAt: number;
}

export interface AssetAudio {
  id: string;
  name: string;
  category: 'misterio' | 'cafe' | 'dramatico' | 'peaceful' | 'aventura' | 'personalizado';
  type: 'synth' | 'url';
  url: string; // Preset theme ID ('theme_mystery', etc.) or direct audio URL / base64 data URL
  sourceType: AssetSourceType;
  mood?: string;
  tags: string[];
  createdAt: number;
}

export interface AssetSfx {
  id: string;
  name: string;
  category: 'interface' | 'ambiente' | 'impacto' | 'suspense' | 'personalizado';
  type: 'synth' | 'url';
  url: string; // Preset synth SFX ('gate_creak', 'thunder', etc.) or direct audio URL / base64 data URL
  sourceType: AssetSourceType;
  description?: string;
  tags: string[];
  createdAt: number;
}

export interface VNAssetLibrary {
  version: string;
  updatedAt: number;
  characters: AssetCharacter[];
  backgrounds: AssetBackground[];
  effects: AssetEffect[];
  audio: AssetAudio[];
  sfx: AssetSfx[];
}
