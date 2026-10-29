/**
 * VN Studio - Asset Picker Modal
 * Visual selector dialog used throughout the script editor, stage inspector, and project settings
 * to pick characters, backgrounds, BGM, SFX, and visual effects from the user's custom Asset Banks.
 */

import React, { useState } from 'react';
import { getAssetLibrary } from '../../utils/assetLibraryStorage';
import {
  AssetCharacter,
  AssetBackground,
  AssetEffect,
  AssetAudio,
  AssetSfx,
} from '../../types/assets';
import { audioEngine } from '../../utils/audioEngine';
import {
  X,
  Search,
  Check,
  Play,
  Square,
  Sparkles,
  Users,
  Image as ImageIcon,
  Music,
  Volume2,
} from 'lucide-react';

export type AssetPickerType = 'character' | 'background' | 'effect' | 'audio' | 'sfx';

interface AssetPickerModalProps {
  type: AssetPickerType;
  title: string;
  currentValue?: string;
  onSelect: (selected: { id: string; url: string; name: string; extra?: any }) => void;
  onClose: () => void;
}

export const AssetPickerModal: React.FC<AssetPickerModalProps> = ({
  type,
  title,
  currentValue,
  onSelect,
  onClose,
}) => {
  const library = getAssetLibrary();
  const [search, setSearch] = useState('');
  const [playingId, setPlayingId] = useState<string | null>(null);

  const handlePlayAudio = (url: string, id: string, isBgm: boolean) => {
    if (playingId === id) {
      audioEngine.stopBgm();
      setPlayingId(null);
    } else {
      audioEngine.stopBgm();
      if (isBgm) {
        audioEngine.playBgm(url);
      } else {
        audioEngine.playSfx(url as any);
      }
      setPlayingId(id);
    }
  };

  const renderContent = () => {
    const term = search.toLowerCase();

    if (type === 'character') {
      const list = library.characters.filter(
        (c) =>
          c.name.toLowerCase().includes(term) ||
          c.role.toLowerCase().includes(term) ||
          c.id.toLowerCase().includes(term)
      );

      return (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 max-h-[460px] overflow-y-auto p-1">
          {list.map((char) => {
            const isSelected = currentValue === char.id || currentValue === char.avatar;
            return (
              <div
                key={char.id}
                onClick={() => {
                  onSelect({ id: char.id, url: char.avatar, name: char.name, extra: char });
                  onClose();
                }}
                className={`p-2.5 rounded-2xl border cursor-pointer transition-all flex flex-col items-center text-center space-y-2 group ${
                  isSelected
                    ? 'bg-amber-950/40 border-amber-400 ring-2 ring-amber-400/50'
                    : 'bg-slate-900 border-slate-800 hover:border-slate-700 hover:bg-slate-850'
                }`}
              >
                <div className="w-20 h-24 rounded-xl overflow-hidden bg-slate-950 flex items-center justify-center border border-slate-800">
                  <img src={char.avatar} alt={char.name} className="h-full w-full object-contain" />
                </div>
                <div className="w-full">
                  <div className="text-xs font-bold text-white truncate">{char.name}</div>
                  <div className="text-[10px] text-slate-400 truncate">{char.role}</div>
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    if (type === 'background') {
      const list = library.backgrounds.filter(
        (b) =>
          b.name.toLowerCase().includes(term) ||
          b.category.toLowerCase().includes(term) ||
          b.id.toLowerCase().includes(term)
      );

      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 max-h-[460px] overflow-y-auto p-1">
          {list.map((bg) => {
            const isSelected = currentValue === bg.id || currentValue === bg.url;
            return (
              <div
                key={bg.id}
                onClick={() => {
                  onSelect({ id: bg.id, url: bg.url, name: bg.name, extra: bg });
                  onClose();
                }}
                className={`rounded-2xl border overflow-hidden cursor-pointer transition-all flex flex-col group ${
                  isSelected
                    ? 'border-amber-400 ring-2 ring-amber-400/50 bg-slate-900'
                    : 'border-slate-800 hover:border-slate-700 bg-slate-900'
                }`}
              >
                <div className="h-28 bg-slate-950 relative overflow-hidden">
                  <img src={bg.url} alt={bg.name} className="w-full h-full object-cover" />
                  <span className="absolute top-1.5 left-1.5 text-[9px] uppercase font-bold px-2 py-0.5 rounded bg-slate-900/90 text-slate-300 border border-slate-700">
                    {bg.category}
                  </span>
                </div>
                <div className="p-2.5">
                  <div className="text-xs font-bold text-white truncate">{bg.name}</div>
                  <div className="text-[10px] text-slate-400 truncate">{bg.description || bg.category}</div>
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    if (type === 'effect') {
      const list = library.effects.filter(
        (e) =>
          e.name.toLowerCase().includes(term) ||
          e.type.toLowerCase().includes(term) ||
          e.id.toLowerCase().includes(term)
      );

      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[460px] overflow-y-auto p-1">
          {list.map((eff) => {
            const isSelected = currentValue === eff.id || currentValue === eff.url;
            return (
              <div
                key={eff.id}
                onClick={() => {
                  onSelect({ id: eff.id, url: eff.url, name: eff.name, extra: eff });
                  onClose();
                }}
                className={`p-3 rounded-2xl border cursor-pointer transition-all flex items-center justify-between gap-3 ${
                  isSelected
                    ? 'border-amber-400 ring-2 ring-amber-400/50 bg-slate-900'
                    : 'border-slate-800 hover:border-slate-700 bg-slate-900'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-slate-950 flex items-center justify-center shrink-0 border border-slate-800">
                    <Sparkles className="w-5 h-5 text-amber-400" />
                  </div>
                  <div className="truncate">
                    <div className="text-xs font-bold text-white truncate">{eff.name}</div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {eff.type} · blend: {eff.blendMode}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    if (type === 'audio') {
      const list = library.audio.filter(
        (a) =>
          a.name.toLowerCase().includes(term) ||
          a.category.toLowerCase().includes(term) ||
          a.id.toLowerCase().includes(term)
      );

      return (
        <div className="space-y-2 max-h-[460px] overflow-y-auto p-1">
          {list.map((aud) => {
            const isSelected = currentValue === aud.id || currentValue === aud.url;
            const isPlaying = playingId === aud.id;
            return (
              <div
                key={aud.id}
                className={`p-3 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                  isSelected
                    ? 'border-amber-400 ring-2 ring-amber-400/50 bg-slate-900'
                    : 'border-slate-800 hover:border-slate-700 bg-slate-900'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePlayAudio(aud.url, aud.id, true);
                    }}
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                      isPlaying
                        ? 'bg-amber-400 text-slate-950 shadow-md'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                    }`}
                    title="Prévia de áudio"
                  >
                    {isPlaying ? (
                      <Square className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    )}
                  </button>

                  <div className="truncate">
                    <div className="text-xs font-bold text-white truncate">{aud.name}</div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {aud.mood || aud.category}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    audioEngine.stopBgm();
                    onSelect({ id: aud.id, url: aud.url, name: aud.name, extra: aud });
                    onClose();
                  }}
                  className="px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-xl text-xs transition-colors shrink-0"
                >
                  Selecionar
                </button>
              </div>
            );
          })}
        </div>
      );
    }

    if (type === 'sfx') {
      const list = library.sfx.filter(
        (s) =>
          s.name.toLowerCase().includes(term) ||
          s.category.toLowerCase().includes(term) ||
          s.id.toLowerCase().includes(term)
      );

      return (
        <div className="space-y-2 max-h-[460px] overflow-y-auto p-1">
          {list.map((sound) => {
            const isSelected = currentValue === sound.id || currentValue === sound.url;
            const isPlaying = playingId === sound.id;
            return (
              <div
                key={sound.id}
                className={`p-3 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                  isSelected
                    ? 'border-amber-400 ring-2 ring-amber-400/50 bg-slate-900'
                    : 'border-slate-800 hover:border-slate-700 bg-slate-900'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePlayAudio(sound.url, sound.id, false);
                    }}
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                      isPlaying
                        ? 'bg-emerald-400 text-slate-950 shadow-md'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                    }`}
                    title="Disparar SFX"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>

                  <div className="truncate">
                    <div className="text-xs font-bold text-white truncate">{sound.name}</div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {sound.description || sound.category}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    audioEngine.stopBgm();
                    onSelect({ id: sound.id, url: sound.url, name: sound.name, extra: sound });
                    onClose();
                  }}
                  className="px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-xl text-xs transition-colors shrink-0"
                >
                  Selecionar
                </button>
              </div>
            );
          })}
        </div>
      );
    }

    return null;
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            {type === 'character' && <Users className="w-5 h-5 text-amber-400" />}
            {type === 'background' && <ImageIcon className="w-5 h-5 text-amber-400" />}
            {type === 'effect' && <Sparkles className="w-5 h-5 text-amber-400" />}
            {type === 'audio' && <Music className="w-5 h-5 text-amber-400" />}
            {type === 'sfx' && <Volume2 className="w-5 h-5 text-amber-400" />}
            <h2 className="text-base font-bold text-white">{title}</h2>
          </div>

          <button
            onClick={() => {
              audioEngine.stopBgm();
              onClose();
            }}
            className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar mídias no banco..."
            className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
          />
        </div>

        {/* Content Items */}
        {renderContent()}

        {/* Footer */}
        <div className="flex items-center justify-end pt-3 border-t border-slate-800">
          <button
            onClick={() => {
              audioEngine.stopBgm();
              onClose();
            }}
            className="px-4 py-2 text-xs text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
