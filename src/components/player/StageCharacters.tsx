/**
 * VN Studio - Multi-Character Responsive Stage Renderer
 * Supports multiple characters interacting simultaneously with active speaker highlighting,
 * alpha channels, expression updates, and responsive positioning.
 */

import React from 'react';
import { VNCharacterOnStage, VNDialogue, StagePosition } from '../../types/vn';
import { PRESET_CHARACTERS } from '../../utils/fallbackRegistry';

interface StageCharactersProps {
  charactersOnStage?: VNCharacterOnStage[];
  currentDialogue?: VNDialogue;
  cameraEffect?: 'none' | 'shake' | 'zoom' | 'flash';
}

export const StageCharacters: React.FC<StageCharactersProps> = ({
  charactersOnStage,
  currentDialogue,
  cameraEffect = 'none',
}) => {
  // If no multi-characters array defined on scene, create fallback character from current dialogue
  const effectiveCharacters: VNCharacterOnStage[] = React.useMemo(() => {
    if (charactersOnStage && charactersOnStage.length > 0) {
      return charactersOnStage;
    }

    if (!currentDialogue) return [];

    let avatar = currentDialogue.characterImage;
    if (!avatar && currentDialogue.characterId) {
      const preset = PRESET_CHARACTERS.find((p) => p.id === currentDialogue.characterId);
      if (preset) avatar = preset.avatar;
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
  }, [charactersOnStage, currentDialogue]);

  if (effectiveCharacters.length === 0) return null;

  // Resolve position alignment classes
  const getPositionClasses = (pos: StagePosition) => {
    switch (pos) {
      case 'far-left':
        return 'left-2 sm:left-6 md:left-12';
      case 'left':
        return 'left-8 sm:left-16 md:left-28 lg:left-36';
      case 'center':
        return 'left-1/2 -translate-x-1/2';
      case 'right':
        return 'right-8 sm:right-16 md:right-28 lg:right-36';
      case 'far-right':
        return 'right-2 sm:right-6 md:right-12';
      default:
        return 'left-1/2 -translate-x-1/2';
    }
  };

  // Determine if a character is currently speaking
  const isSpeaking = (char: VNCharacterOnStage) => {
    if (!currentDialogue) return false;
    if (currentDialogue.activeCharacterId) {
      return currentDialogue.activeCharacterId === char.characterId || currentDialogue.activeCharacterId === char.id;
    }
    const speakerClean = currentDialogue.speaker.trim().toLowerCase();
    const charNameClean = char.name.trim().toLowerCase();
    const charIdClean = char.characterId.trim().toLowerCase();

    return (
      charNameClean.includes(speakerClean) ||
      speakerClean.includes(charNameClean) ||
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

  return (
    <div
      className={`absolute inset-0 pointer-events-none z-10 flex items-end justify-center overflow-hidden pb-24 sm:pb-32 md:pb-36 transition-all duration-500 ${getCameraClass()}`}
    >
      <div className="relative w-full h-full max-w-7xl mx-auto flex items-end">
        {effectiveCharacters.map((char) => {
          // Resolve avatar
          let avatar = char.characterImage;
          if (!avatar && char.characterId) {
            const preset = PRESET_CHARACTERS.find((p) => p.id === char.characterId);
            if (preset) avatar = preset.avatar;
          }

          if (!avatar) return null;

          const speaking = isSpeaking(char);
          const posClass = getPositionClasses(char.position);

          // If there's an active speaker on stage and this character isn't speaking, dim slightly
          const shouldDim = hasAnyActiveSpeaker && !speaking;

          return (
            <div
              key={char.id || char.characterId}
              className={`absolute bottom-0 ${posClass} transition-all duration-300 ease-out flex flex-col items-center select-none origin-bottom`}
              style={{
                transform: `${char.position === 'center' ? 'translateX(-50%)' : ''} ${
                  speaking ? 'scale(1.03)' : shouldDim ? 'scale(0.97)' : 'scale(1)'
                } ${char.isFlipped ? 'scaleX(-1)' : ''}`,
                opacity: shouldDim ? 0.68 : (char.opacity ?? 1),
                filter: shouldDim
                  ? 'brightness(0.75) contrast(0.95)'
                  : speaking
                  ? 'brightness(1.08) drop-shadow(0 15px 35px rgba(0,0,0,0.85))'
                  : 'drop-shadow(0 10px 25px rgba(0,0,0,0.7))',
                zIndex: speaking ? 25 : 20,
              }}
            >
              {/* Optional Speaker indicator badge when multi-character stage is active */}
              {effectiveCharacters.length > 1 && speaking && (
                <div
                  className="mb-2 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase bg-amber-400 text-slate-950 shadow-lg border border-amber-300 animate-pulse"
                  style={{
                    transform: char.isFlipped ? 'scaleX(-1)' : 'none',
                  }}
                >
                  {char.name}
                </div>
              )}

              {/* Character Sprite Graphic (PNG, WebM, or GIF with alpha) */}
              <div className="h-[52vh] sm:h-[62vh] md:h-[72vh] lg:h-[76vh] max-w-[280px] sm:max-w-[380px] md:max-w-[460px] flex items-end">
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
