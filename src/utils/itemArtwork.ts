/**
 * VN Studio - Item Graphic Artworks & Preset Vector Assets
 * High-definition vector graphics (SVG Data URIs) for inventory items,
 * allowing full offline rendering across PC, Web, Itch.io, Steam and YouTube Games.
 */

export interface ItemArtworkPreset {
  id: string;
  name: string;
  category: string;
  svg: string;
}

export const ITEM_ARTWORKS: ItemArtworkPreset[] = [
  {
    id: 'art_key_bronze',
    name: 'Chave Antiga de Bronze',
    category: 'key',
    svg: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120"><defs><radialGradient id="kg" cx="30%" cy="30%" r="70%"><stop offset="0%" stop-color="%23fde68a"/><stop offset="45%" stop-color="%23d97706"/><stop offset="100%" stop-color="%2378350f"/></radialGradient><filter id="ks"><feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="%23000" flood-opacity="0.6"/></filter></defs><g filter="url(%23ks)"><circle cx="40" cy="40" r="24" fill="none" stroke="url(%23kg)" stroke-width="8"/><circle cx="40" cy="40" r="10" fill="none" stroke="%2378350f" stroke-width="3"/><rect x="58" y="35" width="46" height="10" rx="3" fill="url(%23kg)" transform="rotate(45 58 35)"/><rect x="88" y="70" width="8" height="14" rx="2" fill="url(%23kg)" transform="rotate(45 88 70)"/><rect x="76" y="82" width="8" height="10" rx="2" fill="url(%23kg)" transform="rotate(45 76 82)"/><path d="M 32 32 L 48 48 M 48 32 L 32 48" stroke="%23fef3c7" stroke-width="2" opacity="0.6"/></g></svg>`,
  },
  {
    id: 'art_diary_torn',
    name: 'Fragmento de Diário Amarelado',
    category: 'clue',
    svg: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120"><defs><linearGradient id="pg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="%23fef3c7"/><stop offset="70%" stop-color="%23fde68a"/><stop offset="100%" stop-color="%23d97706"/></linearGradient><filter id="ps"><feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="%23000" flood-opacity="0.5"/></filter></defs><g filter="url(%23ps)"><polygon points="25,18 95,18 95,95 85,90 75,98 60,92 45,97 35,88 25,95" fill="url(%23pg)" stroke="%23b45309" stroke-width="2"/><line x1="35" y1="34" x2="85" y2="34" stroke="%2378350f" stroke-width="2" stroke-linecap="round" opacity="0.7"/><line x1="35" y1="46" x2="80" y2="46" stroke="%2378350f" stroke-width="2" stroke-linecap="round" opacity="0.7"/><line x1="35" y1="58" x2="85" y2="58" stroke="%2378350f" stroke-width="2" stroke-linecap="round" opacity="0.7"/><line x1="35" y1="70" x2="68" y2="70" stroke="%2378350f" stroke-width="2" stroke-linecap="round" opacity="0.7"/><circle cx="82" cy="78" r="9" fill="%23dc2626" opacity="0.85"/><text x="82" y="82" fill="%23fee2e2" font-size="9" font-family="serif" text-anchor="middle" font-weight="bold">V</text></g></svg>`,
  },
  {
    id: 'art_lupa_investigacao',
    name: 'Lupa de Precisão',
    category: 'tool',
    svg: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="%23fbbf24"/><stop offset="100%" stop-color="%2392400e"/></linearGradient><radialGradient id="gl" cx="35%" cy="35%" r="65%"><stop offset="0%" stop-color="%23ffffff" stop-opacity="0.8"/><stop offset="50%" stop-color="%2338bdf8" stop-opacity="0.2"/><stop offset="100%" stop-color="%230284c7" stop-opacity="0.5"/></radialGradient><filter id="ls"><feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="%23000" flood-opacity="0.6"/></filter></defs><g filter="url(%23ls)"><circle cx="50" cy="50" r="32" fill="url(%23gl)" stroke="url(%23bg)" stroke-width="7"/><path d="M 32 38 Q 45 28 62 34" fill="none" stroke="%23ffffff" stroke-width="3" stroke-linecap="round" opacity="0.7"/><rect x="72" y="72" width="12" height="38" rx="4" fill="url(%23bg)" transform="rotate(-45 72 72)"/><circle cx="98" cy="98" r="5" fill="%23b45309"/></g></svg>`,
  },
  {
    id: 'art_diario_decifrado',
    name: 'Diário Decifrado (Tinta Invisível)',
    category: 'clue',
    svg: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120"><defs><linearGradient id="dg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="%230f172a"/><stop offset="100%" stop-color="%231e293b"/></linearGradient><linearGradient id="cg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="%2338bdf8"/><stop offset="100%" stop-color="%23818cf8"/></linearGradient><filter id="ds"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="%2338bdf8" flood-opacity="0.4"/></filter></defs><g filter="url(%23ds)"><rect x="24" y="20" width="72" height="80" rx="6" fill="url(%23dg)" stroke="%2338bdf8" stroke-width="2.5"/><line x1="34" y1="36" x2="86" y2="36" stroke="url(%23cg)" stroke-width="2.5" stroke-linecap="round"/><line x1="34" y1="48" x2="80" y2="48" stroke="url(%23cg)" stroke-width="2.5" stroke-linecap="round"/><line x1="34" y1="60" x2="86" y2="60" stroke="url(%23cg)" stroke-width="2.5" stroke-linecap="round"/><circle cx="60" cy="78" r="12" fill="%230284c7" fill-opacity="0.3" stroke="%2338bdf8" stroke-width="2"/><text x="60" y="83" fill="%2338bdf8" font-size="11" font-family="monospace" text-anchor="middle" font-weight="bold">1892</text><polygon points="76,14 84,22 84,14" fill="%23fbbf24"/></g></svg>`,
  },
  {
    id: 'art_oleo_lubrificante',
    name: 'Frasco de Óleo Lubrificante',
    category: 'tool',
    svg: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120"><defs><linearGradient id="og" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="%23fb923c"/><stop offset="100%" stop-color="%23b45309"/></linearGradient><filter id="os"><feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="%23000" flood-opacity="0.6"/></filter></defs><g filter="url(%23os)"><path d="M 45 42 L 75 42 L 80 92 Q 80 98 72 98 L 48 98 Q 40 98 40 92 Z" fill="url(%23og)" stroke="%23f97316" stroke-width="2.5"/><rect x="52" y="24" width="16" height="18" rx="3" fill="%2378350f" stroke="%23d97706" stroke-width="2"/><path d="M 52 24 L 38 12" stroke="%23f97316" stroke-width="4" stroke-linecap="round"/><circle cx="36" cy="10" r="3" fill="%23fbbf24"/><ellipse cx="60" cy="68" rx="14" ry="18" fill="%2378350f" opacity="0.4"/><text x="60" y="73" fill="%23fed7aa" font-size="14" text-anchor="middle">💧</text></g></svg>`,
  },
  {
    id: 'art_chave_mestra',
    name: 'Chave Mestra Polida',
    category: 'key',
    svg: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120"><defs><linearGradient id="mg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="%23fef08a"/><stop offset="50%" stop-color="%23f59e0b"/><stop offset="100%" stop-color="%23b45309"/></linearGradient><filter id="ms"><feDropShadow dx="0" dy="4" stdDeviation="6" flood-color="%23f59e0b" flood-opacity="0.5"/></filter></defs><g filter="url(%23ms)"><polygon points="40,16 48,32 64,40 48,48 40,64 32,48 16,40 32,32" fill="url(%23mg)" stroke="%23fff" stroke-width="1.5"/><circle cx="40" cy="40" r="8" fill="%23020617"/><rect x="58" y="36" width="50" height="8" rx="2" fill="url(%23mg)" transform="rotate(45 58 36)"/><rect x="90" y="72" width="7" height="15" rx="1.5" fill="url(%23mg)" transform="rotate(45 90 72)"/><rect x="80" y="82" width="7" height="12" rx="1.5" fill="url(%23mg)" transform="rotate(45 80 82)"/><circle cx="95" cy="95" r="4" fill="%23fef08a"/></g></svg>`,
  },
  {
    id: 'art_pocao_vitalidade',
    name: 'Elixir de Vitalidade',
    category: 'consumable',
    svg: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120"><defs><radialGradient id="vg" cx="40%" cy="40%" r="60%"><stop offset="0%" stop-color="%23f43f5e"/><stop offset="70%" stop-color="%23be123c"/><stop offset="100%" stop-color="%23881337"/></radialGradient><filter id="vs"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="%23f43f5e" flood-opacity="0.5"/></filter></defs><g filter="url(%23vs)"><circle cx="60" cy="72" r="28" fill="url(%23vg)" stroke="%23fda4af" stroke-width="2.5"/><rect x="52" y="28" width="16" height="20" rx="3" fill="%23ffffff" fill-opacity="0.2" stroke="%23fda4af" stroke-width="2"/><rect x="50" y="20" width="20" height="8" rx="2" fill="%23b45309"/><ellipse cx="60" cy="76" rx="18" ry="12" fill="%23ffffff" fill-opacity="0.2"/><circle cx="52" cy="64" r="3" fill="%23ffffff" opacity="0.8"/><circle cx="68" cy="74" r="4" fill="%23ffffff" opacity="0.6"/></g></svg>`,
  },
  {
    id: 'art_pingente_prata',
    name: 'Relíquia de Prata Antiga',
    category: 'collectible',
    svg: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120"><defs><radialGradient id="sg" cx="30%" cy="30%" r="70%"><stop offset="0%" stop-color="%23ffffff"/><stop offset="50%" stop-color="%23cbd5e1"/><stop offset="100%" stop-color="%23475569"/></radialGradient><radialGradient id="jg" cx="35%" cy="35%" r="65%"><stop offset="0%" stop-color="%23a855f7"/><stop offset="100%" stop-color="%23581c87"/></radialGradient><filter id="ss"><feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="%23000" flood-opacity="0.5"/></filter></defs><g filter="url(%23ss)"><circle cx="60" cy="30" r="10" fill="none" stroke="url(%23sg)" stroke-width="3"/><path d="M 60 40 C 35 55 30 85 60 105 C 90 85 85 55 60 40 Z" fill="url(%23sg)" stroke="%23ffffff" stroke-width="2"/><ellipse cx="60" cy="70" rx="14" ry="18" fill="url(%23jg)" stroke="%23e9d5ff" stroke-width="1.5"/><circle cx="56" cy="64" r="3" fill="%23ffffff" opacity="0.7"/></g></svg>`,
  },
];

/**
 * Normalizes non-base64 SVG data URIs so unencoded '#', '<', '>', '"', newlines,
 * and stray '%' characters never break <img> or CSS url(...) rendering in Electron/Chromium,
 * while preserving already percent-encoded sequences (like %23 or %3C).
 */
export function normalizeSvgDataUri(url?: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!/^data:image\/svg\+xml/i.test(trimmed)) return trimmed;
  const commaIdx = trimmed.indexOf(',');
  if (commaIdx === -1) return trimmed;
  const header = trimmed.slice(0, commaIdx);
  if (/;base64$/i.test(header)) return trimmed;
  const payload = trimmed.slice(commaIdx + 1);
  const safePayload = payload
    .replace(/%(?![0-9a-fA-F]{2})/g, '%25')
    .replace(/#/g, '%23')
    .replace(/"/g, '%22')
    .replace(/</g, '%3C')
    .replace(/>/g, '%3E')
    .replace(/[\r\n]+/g, '%0A')
    .replace(/\t/g, '%20');
  return `${header},${safePayload}`;
}

/**
 * Returns the best visual graphic image URL for an item:
 * 1. item.imageUrl if provided
 * 2. Pre-matched artwork from ITEM_ARTWORKS
 * 3. Fallback based on item.icon or category
 */
export function resolveItemGraphicUrl(item?: { imageUrl?: string; icon?: string; id?: string; category?: string }): string | undefined {
  if (!item) return undefined;
  if (item.imageUrl && item.imageUrl.trim()) {
    return normalizeSvgDataUri(item.imageUrl);
  }

  // Check matching preset artwork by id substring or name
  if (item.id) {
    if (item.id.includes('chave_mestra') || item.id.includes('master')) {
      return ITEM_ARTWORKS.find((a) => a.id === 'art_chave_mestra')?.svg;
    }
    if (item.id.includes('chave')) {
      return ITEM_ARTWORKS.find((a) => a.id === 'art_key_bronze')?.svg;
    }
    if (item.id.includes('decifrado')) {
      return ITEM_ARTWORKS.find((a) => a.id === 'art_diario_decifrado')?.svg;
    }
    if (item.id.includes('diario') || item.id.includes('documento')) {
      return ITEM_ARTWORKS.find((a) => a.id === 'art_diary_torn')?.svg;
    }
    if (item.id.includes('lupa')) {
      return ITEM_ARTWORKS.find((a) => a.id === 'art_lupa_investigacao')?.svg;
    }
    if (item.id.includes('oleo')) {
      return ITEM_ARTWORKS.find((a) => a.id === 'art_oleo_lubrificante')?.svg;
    }
    if (item.id.includes('tonico') || item.id.includes('pocao')) {
      return ITEM_ARTWORKS.find((a) => a.id === 'art_pocao_vitalidade')?.svg;
    }
    if (item.id.includes('pingente') || item.id.includes('reliquia')) {
      return ITEM_ARTWORKS.find((a) => a.id === 'art_pingente_prata')?.svg;
    }
  }

  // Fallback by icon
  const icon = item.icon?.toLowerCase() || '';
  if (icon.includes('key')) return ITEM_ARTWORKS.find((a) => a.id === 'art_key_bronze')?.svg;
  if (icon.includes('book') || icon.includes('file')) return ITEM_ARTWORKS.find((a) => a.id === 'art_diary_torn')?.svg;
  if (icon.includes('search')) return ITEM_ARTWORKS.find((a) => a.id === 'art_lupa_investigacao')?.svg;
  if (icon.includes('flask')) return ITEM_ARTWORKS.find((a) => a.id === 'art_pocao_vitalidade')?.svg;
  if (icon.includes('gem')) return ITEM_ARTWORKS.find((a) => a.id === 'art_pingente_prata')?.svg;

  return undefined;
}
