/**
 * VN Studio - Multi-Character Responsive Stage Renderer
 * Supports multiple characters interacting simultaneously with active speaker highlighting,
 * dynamic expression sprite resolution, free X/Y drag positioning, and entrance/action animations.
 */

import React from 'react';
import { VNCharacterOnStage, VNDialogue, StagePosition } from '../../types/vn';
import { PRESET_CHARACTERS } from '../../utils/fallbackRegistry';
import { getAssetLibrary } from '../../utils/assetLibraryStorage';

interface StageCharactersProps {
  charactersOnStage?: VNCharacterOnStage[];
  currentDialogue?: VNDialogue;
  cameraEffect?: 'none' | 'shake' | 'zoom' | 'flash';
  compactPreview?: boolean;
  interactiveStaging?: boolean;
  onDragCharacterPosition?: (charId: string, customX: number, customY: number) => void;
}

export const StageCharacters: React.FC<StageCharactersProps> = ({
  charactersOnStage,
  currentDialogue,
  cameraEffect = 'none',
  compactPreview = false,
  interactiveStaging = false,
  onDragCharacterPosition,
}) => {
  const assetCharacters = React.useMemo(() => {
    try {
      return getAssetLibrary().characters || [];
    } catch {
      return [];
    }
  }, [charactersOnStage, currentDialogue]);

  const stageContainerRef = React.useRef<HTMLDivElement>(null);
  const [draggingId, setDraggingId] = React.useState<string | null>(null);

  // If no multi-characters array defined on scene, create fallback character from current dialogue
  const effectiveCharacters: VNCharacterOnStage[] = React.useMemo(() => {
    if (charactersOnStage && charactersOnStage.length > 0) {
      return charactersOnStage;
    }

    if (!currentDialogue) return [];

    let avatar = currentDialogue.characterImage;
    if (!avatar && currentDialogue.characterId) {
      const assetMatch = assetCharacters.find((c) => c.id === currentDialogue.characterId);
      const preset = PRESET_CHARACTERS.find((p) => p.id === currentDialogue.characterId);
      avatar = assetMatch?.avatar || preset?.avatar;
    }

    if (!avatar) return [];

    return [
      {
        id: 'single_active_char',
        characterId: currentDialogue.characterId || 'speaker',
        name: currentDialogue.speaker,
        characterImage: avatar,
        position: (currentDialogue.position || 'center') as StagePosition,
        expression: currentDialogue.expression,
      },
    ];
  }, [charactersOnStage, currentDialogue, assetCharacters]);

  const handlePointerMove = React.useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!interactiveStaging || !draggingId || !onDragCharacterPosition || !stageContainerRef.current) return;
      const rect = stageContainerRef.current.getBoundingClientRect();
      const xPct = Math.max(5, Math.min(95, ((e.clientX - rect.left) / rect.width) * 100));
      const yBottomPct = Math.max(0, Math.min(45, ((rect.bottom - e.clientY) / rect.height) * 100 - 15));
      onDragCharacterPosition(draggingId, Math.round(xPct), Math.round(yBottomPct));
    },
    [interactiveStaging, draggingId, onDragCharacterPosition]
  );

  if (effectiveCharacters.length === 0) return null;

  // Resolve position alignment classes when no customX is defined
  const getPositionClasses = (pos: StagePosition) => {
    switch (pos) {
      case 'far-left':
        return compactPreview ? 'left-[8%] -translate-x-1/2' : 'left-2 sm:left-6 md:left-12';
      case 'left':
        return compactPreview ? 'left-[26%] -translate-x-1/2' : 'left-8 sm:left-16 md:left-28 lg:left-36';
      case 'center':
        return 'left-1/2 -translate-x-1/2';
      case 'right':
        return compactPreview ? 'left-[74%] -translate-x-1/2' : 'right-8 sm:right-16 md:right-28 lg:right-36';
      case 'far-right':
        return compactPreview ? 'left-[92%] -translate-x-1/2' : 'right-2 sm:right-6 md:right-12';
      default:
        return 'left-1/2 -translate-x-1/2';
    }
  };

  // Determine if a character is currently speaking
  const isSpeaking = (char: VNCharacterOnStage) => {
    if (!currentDialogue) return false;
    if (currentDialogue.activeCharacterId) {
      return (
        currentDialogue.activeCharacterId === char.characterId ||
        currentDialogue.activeCharacterId === char.id
      );
    }
    const speakerClean = currentDialogue.speaker.trim().toLowerCase();
    const charNameClean = char.name.trim().toLowerCase();
    const charIdClean = char.characterId.trim().toLowerCase();

    return (
      (speakerClean.length > 0 && charNameClean.includes(speakerClean)) ||
      (charNameClean.length > 0 && speakerClean.includes(charNameClean)) ||
      charIdClean === speakerClean
    );
  };

  const hasAnyActiveSpeaker = effectiveCharacters.some((c) => isSpeaking(c));

  // Camera effect transform class
  const getCameraClass = () => {
    switch (cameraEffect) {
      case 'shake':
        return 'animate-[shake_0.4s_ease-in-out]';
      case 'zoom':
        return 'scale-105 transition-transform duration-700';
      case 'flash':
        return 'brightness-125 transition-all duration-300';
      default:
        return '';
    }
  };

  const getActionClasses = (action?: VNDialogue['characterAction']) => {
    switch (action) {
      case 'bounce':
        return 'animate-bounce';
      case 'shake':
        return 'animate-[shake_0.35s_ease-in-out]';
      case 'enter-left':
        return 'animate-in slide-in-from-left-12 fade-in duration-300';
      case 'enter-right':
        return 'animate-in slide-in-from-right-12 fade-in duration-300';
      case 'fade-in':
        return 'animate-in fade-in duration-500';
      case 'exit':
        return 'opacity-0 translate-y-4 transition-all duration-300';
      default:
        return '';
    }
  };

  return (
    <div
      ref={stageContainerRef}
      onPointerMove={handlePointerMove}
      onPointerUp={() => setDraggingId(null)}
      onPointerLeave={() => setDraggingId(null)}
      className={`absolute inset-0 ${
        interactiveStaging ? 'pointer-events-auto' : 'pointer-events-none'
      } z-10 flex items-end justify-center overflow-hidden ${
        compactPreview ? 'pb-10' : 'pb-32 sm:pb-40 md:pb-44'
      } transition-all duration-500 ${getCameraClass()}`}
    >
      <div className="relative w-full h-full max-w-7xl mx-auto flex items-end">
        {effectiveCharacters.map((char) => {
          const speaking = isSpeaking(char);
          const activeExpression =
            (speaking && currentDialogue?.expression) || char.expression || 'neutral';

          // Resolve base and expression sprite from Asset Library or Presets
          const assetEntry = assetCharacters.find(
            (a) =>
              a.id === char.characterId ||
              a.name.toLowerCase() === char.name.toLowerCase()
          );
          const expressionSprite =
            assetEntry?.expressions?.[activeExpression] ||
            assetEntry?.expressions?.neutral;

          let avatar = expressionSprite || char.characterImage || assetEntry?.avatar;
          if (!avatar && char.characterId) {
            const preset = PRESET_CHARACTERS.find((p) => p.id === char.characterId);
            if (preset) avatar = preset.avatar;
          }

          if (!avatar) return null;

          const hasCustomPos = typeof char.customX === 'number';
          const posClass = hasCustomPos ? '' : getPositionClasses(char.position);
          const shouldDim = hasAnyActiveSpeaker && !speaking && !interactiveStaging;
          const baseScale = char.scale ?? 1;
          const activeScale = speaking
            ? baseScale * 1.03
            : shouldDim
            ? baseScale * 0.97
            : baseScale;

          const actionClass = speaking
            ? getActionClasses(currentDialogue?.characterAction)
            : '';

          const translateX =
            hasCustomPos || (compactPreview ? true : char.position === 'center')
              ? 'translateX(-50%)'
              : '';

          return (
            <div
              key={`${char.id || char.characterId}_${
                speaking ? currentDialogue?.id || 'speak' : 'idle'
              }`}
              onPointerDown={(e) => {
                if (!interactiveStaging) return;
                e.stopPropagation();
                setDraggingId(char.id);
              }}
              className={`absolute bottom-0 ${posClass} ${actionClass} ${
                interactiveStaging
                  ? 'cursor-grab active:cursor-grabbing pointer-events-auto ring-2 ring-transparent hover:ring-amber-400/70 rounded-xl'
                  : 'pointer-events-none'
              } transition-all duration-300 ease-out flex flex-col items-center select-none origin-bottom`}
              style={{
                left: hasCustomPos ? `${char.customX}%` : undefined,
                bottom: typeof char.customY === 'number' ? `${char.customY}%` : undefined,
                transform: `${translateX} scale(${activeScale}) ${
                  char.isFlipped ? 'scaleX(-1)' : ''
                }`.trim(),
                opacity:
                  speaking && currentDialogue?.characterAction === 'exit'
                    ? 0
                    : shouldDim
                    ? 0.68
                    : char.opacity ?? 1,
                filter: shouldDim
                  ? 'brightness(0.75) contrast(0.95)'
                  : speaking
                  ? 'brightness(1.08) drop-shadow(0 15px 35px rgba(0,0,0,0.85))'
                  : 'drop-shadow(0 10px 25px rgba(0,0,0,0.7))',
                zIndex: draggingId === char.id ? 40 : speaking ? 25 : 20,
              }}
            >
              {/* Speaker / Interactive Drag Indicator */}
              {((effectiveCharacters.length > 1 && speaking) || interactiveStaging) && (
                <div
                  className={`mb-1 px-2 py-0.5 rounded text-[9px] font-bold tracking-wider uppercase shadow border ${
                    draggingId === char.id
                      ? 'bg-emerald-400 text-slate-950 border-emerald-200'
                      : 'bg-amber-400 text-slate-950 border-amber-300'
                  }`}
                  style={{
                    transform: char.isFlipped ? 'scaleX(-1)' : 'none',
                  }}
                >
                  {char.name}
                  {activeExpression !== 'neutral' ? ` · ${activeExpression}` : ''}
                </div>
              )}

              {/* Character Sprite Graphic (PNG, WebM, or GIF with alpha) */}
              <div
                className={
                  compactPreview
                    ? 'h-36 sm:h-44 max-w-[140px] flex items-end'
                    : 'h-[42dvh] sm:h-[54dvh] md:h-[64dvh] lg:h-[70dvh] max-w-[240px] sm:max-w-[340px] md:max-w-[440px] flex items-end'
                }
              >
                <img
                  src={avatar}
                  alt={char.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-auto object-contain object-bottom pointer-events-none select-none transition-all duration-300"
                  onError={(e) => {
                    (e.target as HTMLElement).style.display = 'none';
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
