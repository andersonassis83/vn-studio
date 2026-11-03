/**
 * VN Studio - Visual Novel Player Engine
 * Supports branching dialogues, variable tracking, conditional choices,
 * auto-play, backlog, save/load, endings gallery, and offline audio.
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  VNProject,
  VNScene,
  VNDialogue,
  VNChoice,
  VNSaveState,
  VNEnding,
  VNInventoryItem,
  VNHotspot,
  VNDifficultyMode,
} from '../../types/vn';
import { audioEngine } from '../../utils/audioEngine';
import {
  PRESET_BACKGROUNDS,
  PRESET_CHARACTERS,
  ASSET_MANSION,
} from '../../utils/fallbackRegistry';
import {
  getSaveSlots,
  saveGameSlot,
  deleteSaveSlot,
  getUnlockedEndings,
  recordUnlockedEnding,
} from '../../utils/storage';
import {
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  History,
  Eye,
  EyeOff,
  Sliders,
  Award,
  ChevronRight,
  Save,
  FolderOpen,
  ArrowLeft,
  X,
  Lock,
  Sparkles,
  BarChart3,
  FastForward,
  Tv,
  Maximize2,
  Minimize2,
  CloudRain,
  Users,
  MousePointer,
  Gauge,
} from 'lucide-react';
import { WeatherLayer } from './WeatherLayer';
import { StageLayerRenderer } from './StageLayerRenderer';
import { StageCharacters } from './StageCharacters';
import { InventoryFooter } from './InventoryFooter';
import { StudioIntroScreen } from './StudioIntroScreen';

interface VNPlayerProps {
  project: VNProject;
  onExit: () => void;
  onOpenEditor?: () => void;
}

export const VNPlayer: React.FC<VNPlayerProps> = ({ project, onExit, onOpenEditor }) => {
  // Navigation / View modes
  const [viewMode, setViewMode] = useState<
    'STUDIO_INTRO' | 'TITLE' | 'PLAYING' | 'ENDING' | 'SAVES_MODAL' | 'SETTINGS_MODAL' | 'ENDINGS_GALLERY'
  >(project.titleScreen?.studioIntro?.enabled !== false ? 'STUDIO_INTRO' : 'TITLE');

  // Game state
  const [currentSceneId, setCurrentSceneId] = useState<string>(project.initialSceneId || project.scenes[0]?.id || '');
  const [dialogueIndex, setDialogueIndex] = useState<number>(0);
  const [variables, setVariables] = useState<Record<string, number>>({});
  const [inventory, setInventory] = useState<string[]>([]);
  const [history, setHistory] = useState<Array<{ speaker: string; text: string }>>([]);
  const [activeEnding, setActiveEnding] = useState<VNEnding | null>(null);

  // Typewriter state
  const [displayedText, setDisplayedText] = useState<string>('');
  const [isTyping, setIsTyping] = useState<boolean>(false);
  const typewriterTimerRef = useRef<number | null>(null);

  // Player UI state
  const [isUiHidden, setIsUiHidden] = useState<boolean>(false);
  const [isAutoPlay, setIsAutoPlay] = useState<boolean>(false);
  const [isFastForward, setIsFastForward] = useState<boolean>(false);
  const [showBacklog, setShowBacklog] = useState<boolean>(false);
  const [showAttributesSheet, setShowAttributesSheet] = useState<boolean>(false);
  const [floatingNotification, setFloatingNotification] = useState<string | null>(null);
  const [unlockedEndings, setUnlockedEndings] = useState<string[]>([]);
  const [isMuted, setIsMuted] = useState<boolean>(audioEngine.getIsMuted());
  const [stageAspectMode, setStageAspectMode] = useState<'fluid' | 'cinema'>('fluid');

  // Game Difficulty: 'easy' vs 'hard' (suppressed glowing circles & attribute hints)
  const [difficulty, setDifficulty] = useState<VNDifficultyMode>(
    project.titleScreen?.defaultDifficulty || 'easy'
  );

  // Point and Click (PAC) state
  const [triggeredHotspots, setTriggeredHotspots] = useState<string[]>([]);
  const [activeObservation, setActiveObservation] = useState<{
    title: string;
    speaker?: string;
    text: string;
    targetSceneId?: string;
  } | null>(null);
  const [pacDialogueDismissed, setPacDialogueDismissed] = useState<boolean>(false);

  // Settings
  const [settings, setSettings] = useState({
    textSpeed: project.settings?.textSpeed || 25,
    autoSpeed: project.settings?.autoSpeed || 1800,
    bgmVolume: project.settings?.bgmVolume || 0.4,
    sfxVolume: project.settings?.sfxVolume || 0.5,
  });

  // Load unlocked endings on mount
  useEffect(() => {
    setUnlockedEndings(getUnlockedEndings(project.id));
  }, [project.id]);

  // Current scene lookup
  const currentScene: VNScene | undefined = useMemo(() => {
    return project.scenes.find((s) => s.id === currentSceneId) || project.scenes[0];
  }, [project.scenes, currentSceneId]);

  const isPacMode = currentScene?.mode === 'point_and_click';

  // Reset PAC observations on scene change
  useEffect(() => {
    setActiveObservation(null);
    setPacDialogueDismissed(false);
  }, [currentSceneId]);

  // Current dialogue lookup
  const currentDialogue: VNDialogue | undefined = useMemo(() => {
    if (!currentScene || !currentScene.dialogues) return undefined;
    return currentScene.dialogues[dialogueIndex];
  }, [currentScene, dialogueIndex]);

  // Are we at the end of dialogues in current scene?
  const isEndOfDialogues = useMemo(() => {
    if (!currentScene) return true;
    return dialogueIndex >= currentScene.dialogues.length - 1;
  }, [currentScene, dialogueIndex]);

  // Initialize variables map
  const initVariables = () => {
    const map: Record<string, number> = {};
    project.variables.forEach((v) => {
      map[v.key] = v.initialValue;
    });
    return map;
  };

  // Start new game
  const handleStartNewGame = () => {
    audioEngine.playSfx('choice');
    const freshVars = initVariables();
    setVariables(freshVars);
    setInventory([]);
    setTriggeredHotspots([]);
    setActiveObservation(null);
    setPacDialogueDismissed(false);
    setCurrentSceneId(project.initialSceneId || project.scenes[0]?.id || '');
    setDialogueIndex(0);
    setHistory([]);
    setActiveEnding(null);
    setViewMode('PLAYING');
  };

  // Use Item from Inventory Footer
  const handleUseItem = (item: VNInventoryItem) => {
    audioEngine.playSfx('choice');
    if (item.variableEffectsOnUse) {
      setVariables((prev) => {
        const next = { ...prev };
        Object.entries(item.variableEffectsOnUse!).forEach(([k, delta]) => {
          next[k] = (next[k] ?? 0) + delta;
        });
        return next;
      });
    }

    if (item.consumeOnUse) {
      setInventory((prev) => prev.filter((id) => id !== item.id));
    }

    setFloatingNotification(item.useMessage || `Você utilizou ${item.name}!`);
    setTimeout(() => setFloatingNotification(null), 3500);
  };

  // Combine / Fuse Items (Drag and Drop in Inventory)
  const handleCombineItems = (itemAId: string, itemBId: string) => {
    const recipes = project.itemRecipes || [];
    const recipe = recipes.find(
      (r) =>
        (r.itemAId === itemAId && r.itemBId === itemBId) ||
        (r.itemAId === itemBId && r.itemBId === itemAId)
    );

    const catalog = project.items || [];
    const itemA = catalog.find((i) => i.id === itemAId);
    const itemB = catalog.find((i) => i.id === itemBId);

    if (recipe) {
      const resultItem = catalog.find((i) => i.id === recipe.resultItemId);
      const sfx = (recipe.sfx as any) || 'sparkle';
      audioEngine.playSfx(sfx);

      setInventory((prev) => {
        let next = [...prev];
        if (recipe.consumeIngredients !== false) {
          next = next.filter((id) => id !== itemAId && id !== itemBId);
        }
        if (!next.includes(recipe.resultItemId)) {
          next.push(recipe.resultItemId);
        }
        return next;
      });

      const msg =
        recipe.message ||
        `✦ Fusão Realizada: ${itemA?.name || itemAId} + ${itemB?.name || itemBId} ➔ ${resultItem?.name || recipe.resultItemId}!`;
      setFloatingNotification(msg);
      setTimeout(() => setFloatingNotification(null), 4500);
    } else {
      audioEngine.playSfx('warning');
      setFloatingNotification(
        `Não é possível combinar "${itemA?.name || itemAId}" com "${itemB?.name || itemBId}".`
      );
      setTimeout(() => setFloatingNotification(null), 3000);
    }
  };

  // Point and Click (PAC) Hotspot Interaction Handler
  const handleTriggerHotspot = (hotspot: VNHotspot) => {
    // 1. Check required item lock
    if (hotspot.requiredItemId && !inventory.includes(hotspot.requiredItemId)) {
      audioEngine.playSfx('warning');
      const reqItem = (project.items || []).find((i) => i.id === hotspot.requiredItemId);
      setFloatingNotification(
        hotspot.requiredItemFailedMessage ||
          `Trancado! Requer: ${reqItem?.name || 'Item Especial'}`
      );
      setTimeout(() => setFloatingNotification(null), 3500);
      return;
    }

    // 2. Play sound effect
    const sfxName =
      (hotspot.sfx as any) ||
      (hotspot.actionType === 'change_scene'
        ? 'gate_creak'
        : hotspot.actionType === 'collect_item'
        ? 'chime'
        : 'click');
    audioEngine.playSfx(sfxName);

    // 3. Item reward
    if (hotspot.itemRewardId && !inventory.includes(hotspot.itemRewardId)) {
      setInventory((prev) => [...prev, hotspot.itemRewardId!]);
      const rewardItem = (project.items || []).find((i) => i.id === hotspot.itemRewardId);
      setFloatingNotification(`✦ Item Encontrado: ${rewardItem?.name || hotspot.itemRewardId}!`);
      setTimeout(() => setFloatingNotification(null), 4000);
    }

    // 4. Variables modification (+/-)
    if (hotspot.variableEffects) {
      const changes: string[] = [];
      setVariables((prev) => {
        const next = { ...prev };
        Object.entries(hotspot.variableEffects!).forEach(([key, delta]) => {
          const current = next[key] ?? 0;
          next[key] = current + delta;
          const varDef = project.variables.find((v) => v.key === key);
          const sign = delta > 0 ? `+${delta}` : `${delta}`;
          changes.push(`${sign} ${varDef?.name || key}`);
        });
        return next;
      });

      if (changes.length > 0 && !hotspot.itemRewardId && difficulty !== 'hard') {
        setFloatingNotification(changes.join('  ·  '));
        setTimeout(() => setFloatingNotification(null), 3500);
      }
    }

    // 5. Consumed once
    if (hotspot.consumedOnce) {
      setTriggeredHotspots((prev) => [...prev, hotspot.id]);
    }

    // 6. Observation dialogue speech or direct transition
    if (hotspot.customDialogueText) {
      setActiveObservation({
        title: hotspot.title,
        speaker: hotspot.speaker || currentDialogue?.speaker || 'Arthur',
        text: hotspot.customDialogueText,
        targetSceneId: hotspot.targetSceneId,
      });

      setHistory((prev) => [
        ...prev,
        {
          speaker: hotspot.speaker || hotspot.title,
          text: hotspot.customDialogueText!,
        },
      ]);
    } else if (hotspot.targetSceneId) {
      transitionToScene(hotspot.targetSceneId);
    }
  };

  // Stop BGM when unmounting VNPlayer
  useEffect(() => {
    return () => {
      audioEngine.stopBgm();
    };
  }, []);

  // Scene & BGM audio controller
  useEffect(() => {
    if (viewMode === 'TITLE') {
      const titleBgm = project.titleScreen?.bgmTheme || 'theme_mystery';
      audioEngine.playBgm(titleBgm);
    } else if (viewMode === 'PLAYING' && currentScene) {
      const sceneBgm = currentScene.bgmTheme || project.titleScreen?.bgmTheme || 'theme_mystery';
      audioEngine.playBgm(sceneBgm);
    } else if (viewMode === 'ENDING') {
      audioEngine.playBgm('theme_peaceful');
    }
  }, [viewMode, currentScene, project.titleScreen]);

  const handleSafeExit = () => {
    audioEngine.stopBgm();
    onExit();
  };

  const handleSafeOpenEditor = () => {
    audioEngine.stopBgm();
    if (onOpenEditor) onOpenEditor();
  };

  // Typewriter effect when dialogue changes
  useEffect(() => {
    if (viewMode !== 'PLAYING' || !currentDialogue) return;

    if (typewriterTimerRef.current) {
      clearInterval(typewriterTimerRef.current);
    }

    // Play SFX on dialogue line
    if (currentDialogue.sfx && currentDialogue.sfx !== 'none') {
      audioEngine.playSfx(currentDialogue.sfx);
    }

    // Grant item reward on dialogue line if configured
    if (currentDialogue.itemRewardId && !inventory.includes(currentDialogue.itemRewardId)) {
      const rewardItem = (project.items || []).find((i) => i.id === currentDialogue.itemRewardId);
      if (rewardItem) {
        setInventory((prev) => [...prev, rewardItem.id]);
        audioEngine.playSfx('chime');
        setFloatingNotification(`✦ Item Coletado: ${rewardItem.name}`);
        setTimeout(() => setFloatingNotification(null), 3500);
      }
    }

    const fullText = currentDialogue.text || '';
    if (isFastForward) {
      setDisplayedText(fullText);
      setIsTyping(false);
      return;
    }

    let charIdx = 0;
    setIsTyping(true);
    setDisplayedText('');

    const speed = Math.max(8, settings.textSpeed * (currentDialogue.textSpeedMultiplier || 1));

    typewriterTimerRef.current = window.setInterval(() => {
      charIdx++;
      setDisplayedText(fullText.slice(0, charIdx));

      // Optional subtle typewriter tick
      if (charIdx % 3 === 0) {
        audioEngine.playSfx('typewriter');
      }

      if (charIdx >= fullText.length) {
        if (typewriterTimerRef.current) clearInterval(typewriterTimerRef.current);
        setIsTyping(false);
      }
    }, speed);

    return () => {
      if (typewriterTimerRef.current) clearInterval(typewriterTimerRef.current);
    };
  }, [currentDialogue, viewMode, isFastForward, settings.textSpeed]);

  // Auto-play timer
  useEffect(() => {
    if (!isAutoPlay || isTyping || viewMode !== 'PLAYING') return;

    // If at end of scene with choices, stop autoplay
    if (isEndOfDialogues && currentScene?.choices && currentScene.choices.length > 0) {
      setIsAutoPlay(false);
      return;
    }

    const timer = setTimeout(() => {
      handleAdvanceDialogue();
    }, settings.autoSpeed);

    return () => clearTimeout(timer);
  }, [isAutoPlay, isTyping, viewMode, isEndOfDialogues, settings.autoSpeed]);

  // Advance dialogue or transition scene
  const handleAdvanceDialogue = () => {
    if (isTyping && currentDialogue) {
      // Instant reveal
      if (typewriterTimerRef.current) clearInterval(typewriterTimerRef.current);
      setDisplayedText(currentDialogue.text);
      setIsTyping(false);
      return;
    }

    if (!currentScene) return;

    // Record into history
    if (currentDialogue) {
      setHistory((prev) => [
        ...prev,
        { speaker: currentDialogue.speaker, text: currentDialogue.text },
      ]);
    }

    if (!isEndOfDialogues) {
      setDialogueIndex((prev) => prev + 1);
      return;
    }

    // In Point and Click mode, reaching end of dialogues unlocks stage exploration
    if (isPacMode) {
      setPacDialogueDismissed(true);
      return;
    }

    // Check if current scene is an ending
    if (currentScene.isEnding) {
      triggerEnding(currentScene.endingId);
      return;
    }

    // If scene has choices, wait for player to pick
    if (currentScene.choices && currentScene.choices.length > 0) {
      return;
    }

    // Flow directly to next scene if specified
    if (currentScene.nextSceneId) {
      transitionToScene(currentScene.nextSceneId);
    }
  };

  // Transition to target scene
  const transitionToScene = (targetSceneId: string) => {
    const nextScene = project.scenes.find((s) => s.id === targetSceneId);
    if (!nextScene) {
      // Graceful fallback to initial scene or ending
      console.warn(`Cena "${targetSceneId}" não encontrada. Retornando ao início.`);
      setCurrentSceneId(project.initialSceneId);
      setDialogueIndex(0);
      return;
    }

    audioEngine.playSfx('page_turn');
    setCurrentSceneId(targetSceneId);
    setDialogueIndex(0);
  };

  // Choice Selection
  const handleSelectChoice = (choice: VNChoice) => {
    if (!checkChoiceCondition(choice)) {
      audioEngine.playSfx('warning');
      return;
    }

    audioEngine.playSfx('choice');

    // Apply variable changes
    if (choice.variableEffects) {
      const changes: string[] = [];
      setVariables((prev) => {
        const next = { ...prev };
        Object.entries(choice.variableEffects!).forEach(([key, delta]) => {
          const current = next[key] ?? 0;
          next[key] = current + delta;

          // Find display name
          const varDef = project.variables.find((v) => v.key === key);
          const varName = varDef?.name || key;
          const sign = delta > 0 ? `+${delta}` : `${delta}`;
          changes.push(`${sign} ${varName}`);
        });
        return next;
      });

      if (changes.length > 0 && difficulty !== 'hard') {
        setFloatingNotification(changes.join('  ·  '));
        setTimeout(() => setFloatingNotification(null), 3200);
      }
    }

    // Process Item Rewards
    if (choice.itemRewards && choice.itemRewards.length > 0) {
      const newItems = choice.itemRewards.filter((id) => !inventory.includes(id));
      if (newItems.length > 0) {
        setInventory((prev) => [...prev, ...newItems]);
        const names = newItems
          .map((id) => (project.items || []).find((i) => i.id === id)?.name || id)
          .join(', ');
        setFloatingNotification(`✦ Item Obtido: ${names}`);
        audioEngine.playSfx('chime');
      }
    }

    // Process Item Removals (e.g. key consumed)
    if (choice.itemRemovals && choice.itemRemovals.length > 0) {
      setInventory((prev) => prev.filter((id) => !choice.itemRemovals!.includes(id)));
    }

    transitionToScene(choice.targetSceneId);
  };

  // Verify condition for choice
  const checkChoiceCondition = (choice: VNChoice): boolean => {
    // Check item requirement first
    if (choice.requiredItemId && !inventory.includes(choice.requiredItemId)) {
      return false;
    }

    if (!choice.condition) return true;
    const currentVal = variables[choice.condition.variableKey] ?? 0;
    const targetVal = choice.condition.value;
    switch (choice.condition.operator) {
      case '>=':
        return currentVal >= targetVal;
      case '<=':
        return currentVal <= targetVal;
      case '>':
        return currentVal > targetVal;
      case '<':
        return currentVal < targetVal;
      case '==':
        return currentVal === targetVal;
      case '!=':
        return currentVal !== targetVal;
      default:
        return true;
    }
  };

  // Trigger Ending sequence
  const triggerEnding = (endingId?: string) => {
    audioEngine.playSfx('chime');
    let targetEnding: VNEnding | undefined;

    if (endingId) {
      targetEnding = project.endings.find((e) => e.id === endingId);
    }

    // If not found or not specified, pick based on conditions
    if (!targetEnding) {
      targetEnding =
        project.endings.find((e) => {
          if (!e.requiredConditions || e.requiredConditions.length === 0) return false;
          return e.requiredConditions.every((cond) => {
            const val = variables[cond.variableKey] ?? 0;
            if (cond.operator === '>=') return val >= cond.value;
            if (cond.operator === '<=') return val <= cond.value;
            if (cond.operator === '==') return val === cond.value;
            return true;
          });
        }) || project.endings[0];
    }

    if (targetEnding) {
      recordUnlockedEnding(project.id, targetEnding.id);
      setUnlockedEndings(getUnlockedEndings(project.id));
      setActiveEnding(targetEnding);
    }
    setViewMode('ENDING');
  };

  // Resolve background URL with fallback
  const getSceneBackground = (bgKeyOrUrl?: string): string => {
    if (!bgKeyOrUrl) return ASSET_MANSION;
    const preset = PRESET_BACKGROUNDS.find((p) => p.id === bgKeyOrUrl);
    if (preset) return preset.url;
    return bgKeyOrUrl;
  };

  // Resolve character image with fallback
  const getCharacterAvatar = (d?: VNDialogue): string | null => {
    if (!d) return null;
    if (d.characterImage) return d.characterImage;
    if (d.characterId) {
      const preset = PRESET_CHARACTERS.find((p) => p.id === d.characterId);
      if (preset) return preset.avatar;
    }
    return null;
  };

  // Quick save to slot 1
  const handleQuickSave = () => {
    audioEngine.playSfx('click');
    const saveState: VNSaveState = {
      id: `save_${Date.now()}`,
      slotNumber: 1,
      projectId: project.id,
      projectTitle: project.title,
      timestamp: Date.now(),
      sceneId: currentSceneId,
      sceneTitle: currentScene?.title || '',
      dialogueIndex,
      variables,
      inventory,
      triggeredHotspots,
      difficulty,
      history,
      playTimeSeconds: 0,
    };
    saveGameSlot(saveState);
    setFloatingNotification('Jogo salvo com sucesso no Slot 1');
    setTimeout(() => setFloatingNotification(null), 2500);
  };

  // Quick load from slot 1
  const handleQuickLoad = () => {
    const slots = getSaveSlots(project.id);
    const slot1 = slots.find((s) => s.slotNumber === 1);
    if (!slot1) {
      setFloatingNotification('Nenhum salvamento encontrado no Slot 1');
      setTimeout(() => setFloatingNotification(null), 2500);
      return;
    }
    loadSaveState(slot1);
  };

  const loadSaveState = (slot: VNSaveState) => {
    audioEngine.playSfx('choice');
    setCurrentSceneId(slot.sceneId);
    setDialogueIndex(slot.dialogueIndex);
    setVariables(slot.variables || {});
    setInventory(slot.inventory || []);
    setTriggeredHotspots(slot.triggeredHotspots || []);
    if (slot.difficulty) {
      setDifficulty(slot.difficulty);
    }
    setActiveObservation(null);
    setPacDialogueDismissed(false);
    setHistory(slot.history || []);
    setViewMode('PLAYING');
    setFloatingNotification(`Carregado: ${slot.sceneTitle}`);
    setTimeout(() => setFloatingNotification(null), 2500);
  };

  // Toggle Mute
  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    audioEngine.setMuted(next);
  };

  // Keyboard navigation shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (viewMode !== 'PLAYING') return;

      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        handleAdvanceDialogue();
      } else if (e.code === 'KeyH') {
        setIsUiHidden((prev) => !prev);
      } else if (e.code === 'KeyL') {
        setShowBacklog((prev) => !prev);
      } else if (e.code === 'KeyA') {
        setIsAutoPlay((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [viewMode, isTyping, currentDialogue, currentScene]);

  // Render Studio Presentation (a-brain GAMES Intro)
  if (viewMode === 'STUDIO_INTRO') {
    return (
      <StudioIntroScreen
        studioIntro={project.titleScreen?.studioIntro}
        onComplete={() => {
          setViewMode('TITLE');
        }}
      />
    );
  }

  // Render Title Screen
  if (viewMode === 'TITLE') {
    const bgUrl = getSceneBackground(project.titleScreen?.background);
    const themeColor = project.titleScreen?.themeColor || '#f59e0b';
    const slots = getSaveSlots(project.id);
    const hasSaves = slots.length > 0;

    return (
      <div className="relative w-full h-screen overflow-hidden bg-slate-950 flex flex-col justify-between select-none">
        {/* Background Image with Ken Burns motion */}
        <div className="absolute inset-0 z-0 overflow-hidden">
          <img
            src={bgUrl}
            alt="Title Screen Background"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover animate-kenburns filter brightness-75 contrast-105"
            onError={(e) => {
              (e.target as HTMLImageElement).src = ASSET_MANSION;
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-slate-950/60" />
        </div>

        {/* Top bar on title screen */}
        <div className="relative z-10 flex items-center justify-between px-8 py-6">
          <div className="flex items-center gap-3">
            <span className="font-serif-novel text-xl tracking-wider text-amber-400 font-bold drop-shadow">
              VN STUDIO
            </span>
            <span className="text-xs text-slate-400">· Modo de Execução</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={toggleMute}
              className="p-2.5 rounded-lg bg-slate-900/80 text-slate-200 hover:text-white hover:bg-slate-800 transition-colors border border-slate-700/60 shadow-sm"
              title={isMuted ? 'Ativar Som' : 'Silenciar'}
            >
              {isMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
            </button>
            {onOpenEditor && (
              <button
                onClick={handleSafeOpenEditor}
                className="px-4 py-2 text-xs font-semibold text-slate-200 bg-slate-900/80 hover:bg-slate-800 border border-slate-700/60 rounded-lg transition-colors whitespace-nowrap"
              >
                Editar Jogo
              </button>
            )}
            <button
              onClick={handleSafeExit}
              className="px-4 py-2 text-xs font-semibold text-slate-300 hover:text-white bg-slate-900/60 hover:bg-slate-800/80 rounded-lg border border-slate-700/40 transition-colors whitespace-nowrap"
            >
              Voltar ao Início
            </button>
          </div>
        </div>

        {/* Center Title & Action Menu */}
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 text-center max-w-4xl mx-auto">
          <div className="mb-2 inline-flex items-center gap-2 text-xs font-semibold tracking-widest uppercase text-amber-400/90 bg-amber-950/40 border border-amber-800/40 px-3 py-1 rounded-md backdrop-blur-sm">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>Visual Novel Interativa</span>
          </div>

          <h1
            className="text-4xl sm:text-5xl md:text-6xl font-bold font-serif-novel tracking-wide text-white drop-shadow-lg mb-4 text-balance"
            style={{ textShadow: `0 0 28px ${themeColor}40` }}
          >
            {project.titleScreen?.title || project.title}
          </h1>

          <p className="text-base sm:text-lg text-slate-300 max-w-2xl font-light mb-8 drop-shadow">
            {project.titleScreen?.subtitle || project.description}
          </p>

          {/* Difficulty Mode Selector */}
          {project.titleScreen?.showDifficultySelector !== false && (
            <div className="mb-6 w-full max-w-xs bg-slate-900/85 border border-slate-700/80 rounded-2xl p-2.5 backdrop-blur-md shadow-xl flex flex-col gap-2">
              <div className="flex items-center justify-between px-1.5 text-[11px] text-slate-400 font-medium">
                <span className="flex items-center gap-1">
                  <Gauge className="w-3.5 h-3.5 text-amber-400" />
                  Dificuldade da Campanha
                </span>
                <span className="font-semibold text-slate-300">
                  {difficulty === 'hard' ? 'Hardcore' : 'Normal'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-950/80 rounded-xl border border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setDifficulty('easy');
                    audioEngine.playSfx('choice');
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    difficulty === 'easy'
                      ? 'bg-emerald-600 text-white shadow-md shadow-emerald-950 scale-[1.02]'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                  }`}
                >
                  <span className="text-sm">🟢</span>
                  <span>Fácil</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDifficulty('hard');
                    audioEngine.playSfx('choice');
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    difficulty === 'hard'
                      ? 'bg-rose-600 text-white shadow-md shadow-rose-950 scale-[1.02]'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                  }`}
                >
                  <span className="text-sm">🔴</span>
                  <span>Difícil</span>
                </button>
              </div>
              <p className="text-[10px] text-slate-400 px-1 text-center leading-tight">
                {difficulty === 'hard'
                  ? 'Modo Difícil: Círculos brilhantes do Point & Click e avisos de atributos ficam ocultos.'
                  : 'Modo Fácil: Pistas visuais com círculos brilhantes e previsão de atributos ativadas.'}
              </p>
            </div>
          )}

          {/* Title Menu Buttons */}
          <div className="flex flex-col gap-3.5 w-full max-w-xs">
            <button
              onClick={handleStartNewGame}
              className="w-full py-3.5 px-6 rounded-xl font-semibold text-sm tracking-wide text-white transition-all shadow-lg hover:shadow-xl hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center gap-2"
              style={{
                backgroundColor: themeColor,
                boxShadow: `0 8px 24px -4px ${themeColor}60`,
              }}
            >
              <Play className="w-4 h-4 fill-white" />
              <span>{project.titleScreen?.startButtonText || 'Novo Jogo'}</span>
            </button>

            {hasSaves && (
              <button
                onClick={() => setViewMode('SAVES_MODAL')}
                className="w-full py-3 px-6 rounded-xl font-medium text-sm text-slate-200 bg-slate-900/85 hover:bg-slate-800/90 border border-slate-700/80 hover:border-slate-600 transition-all shadow-md flex items-center justify-center gap-2"
              >
                <FolderOpen className="w-4 h-4 text-amber-400" />
                <span>{project.titleScreen?.continueButtonText || 'Continuar'}</span>
              </button>
            )}

            {project.titleScreen?.showEndingsGallery && (
              <button
                onClick={() => setViewMode('ENDINGS_GALLERY')}
                className="w-full py-3 px-6 rounded-xl font-medium text-sm text-slate-200 bg-slate-900/85 hover:bg-slate-800/90 border border-slate-700/80 hover:border-slate-600 transition-all shadow-md flex items-center justify-center gap-2"
              >
                <Award className="w-4 h-4 text-yellow-400" />
                <span>Galeria de Finais ({unlockedEndings.length}/{project.endings.length})</span>
              </button>
            )}

            {project.titleScreen?.showSettings && (
              <button
                onClick={() => setViewMode('SETTINGS_MODAL')}
                className="w-full py-2.5 px-6 rounded-xl font-medium text-xs text-slate-300 bg-slate-900/60 hover:bg-slate-800/70 border border-slate-800 hover:border-slate-700 transition-all flex items-center justify-center gap-2"
              >
                <Sliders className="w-3.5 h-3.5 text-slate-400" />
                <span>Preferências de Áudio & Texto</span>
              </button>
            )}

            {/* Replay Studio Presentation */}
            {project.titleScreen?.studioIntro?.enabled !== false && (
              <button
                onClick={() => {
                  audioEngine.stopBgm();
                  setViewMode('STUDIO_INTRO');
                }}
                className="w-full py-2 px-6 rounded-xl font-medium text-[11px] text-cyan-300/80 hover:text-cyan-200 bg-slate-950/70 hover:bg-slate-900 border border-cyan-900/40 hover:border-cyan-700/60 transition-all flex items-center justify-center gap-2"
                title="Rever apresentação de abertura do estúdio a-brain GAMES"
              >
                <Tv className="w-3 h-3 text-cyan-400" />
                <span>Apresentação do Estúdio (a-brain)</span>
              </button>
            )}
          </div>
        </div>

        {/* Footer info */}
        <div className="relative z-10 flex items-center justify-between px-8 py-5 text-xs text-slate-400 border-t border-slate-800/40 backdrop-blur-sm">
          <span>Criado por {project.author || 'VN Studio'} · v{project.version || '1.0.0'}</span>
          <span className="hidden sm:inline">Engine VN Studio Offline · JSON Nativo</span>
        </div>

        {/* Modals on Title Screen */}
        {renderSavesModal()}
        {renderSettingsModal()}
        {renderEndingsModal()}
      </div>
    );
  }

  // Render Endings Screen
  if (viewMode === 'ENDING' && activeEnding) {
    const endingBg = getSceneBackground(activeEnding.image || project.titleScreen?.background);
    const typeBadges = {
      true: { label: 'Final Verdadeiro', color: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
      good: { label: 'Final Bom', color: 'bg-blue-500/20 text-blue-300 border-blue-500/40' },
      bad: { label: 'Final Trágico', color: 'bg-rose-500/20 text-rose-300 border-rose-500/40' },
      neutral: { label: 'Final Neutro', color: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
      secret: { label: 'Final Secreto', color: 'bg-purple-500/20 text-purple-300 border-purple-500/40' },
    };

    const badge = typeBadges[activeEnding.type] || typeBadges.good;

    return (
      <div className="relative w-full h-screen overflow-hidden bg-slate-950 flex flex-col justify-between select-none">
        <div className="absolute inset-0 z-0">
          <img
            src={endingBg}
            alt="Ending Background"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover filter brightness-50"
            onError={(e) => {
              (e.target as HTMLImageElement).src = ASSET_MANSION;
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/70 to-slate-950/50" />
        </div>

        <div className="relative z-10 flex items-center justify-between px-8 py-6">
          <span className="font-serif-novel text-lg text-amber-400 font-bold tracking-widest">
            VN STUDIO · DESFECHO
          </span>
          <button
            onClick={() => setViewMode('TITLE')}
            className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-white bg-slate-900/80 rounded-lg border border-slate-700 transition-colors"
          >
            Menu Principal
          </button>
        </div>

        <div className="relative z-10 max-w-2xl mx-auto px-6 text-center my-auto">
          <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold border mb-4 ${badge.color}`}>
            <Award className="w-3.5 h-3.5" />
            <span>{badge.label}</span>
          </div>

          <h2 className="text-3xl sm:text-4xl font-serif-novel font-bold text-white mb-4 drop-shadow-md">
            {activeEnding.title}
          </h2>

          <p className="text-base text-slate-300 leading-relaxed mb-8 max-w-xl mx-auto">
            {activeEnding.description}
          </p>

          {/* End-Game Attributes Summary */}
          {project.variables.length > 0 && (
            <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 mb-8 backdrop-blur-sm max-w-md mx-auto">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3 text-left">
                Pontuação Final dos Atributos
              </h4>
              <div className="space-y-2.5">
                {project.variables.map((v) => {
                  const val = variables[v.key] ?? v.initialValue;
                  return (
                    <div key={v.id} className="flex items-center justify-between text-xs">
                      <span className="text-slate-300 font-medium">{v.name}</span>
                      <span className="font-mono text-amber-400 font-bold">{val}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center justify-center gap-4">
            <button
              onClick={handleStartNewGame}
              className="py-3 px-6 rounded-xl font-semibold text-sm text-slate-950 bg-amber-400 hover:bg-amber-300 transition-colors shadow-lg flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Jogar Novamente</span>
            </button>
            <button
              onClick={() => setViewMode('ENDINGS_GALLERY')}
              className="py-3 px-6 rounded-xl font-medium text-sm text-slate-200 bg-slate-900/90 hover:bg-slate-800 border border-slate-700 transition-colors flex items-center gap-2"
            >
              <Award className="w-4 h-4 text-amber-400" />
              <span>Ver Todos os Finais</span>
            </button>
          </div>
        </div>

        <div className="relative z-10 px-8 py-5 text-center text-xs text-slate-500">
          Desfecho registrado com sucesso na Galeria de Conquistas.
        </div>
      </div>
    );
  }

  // Active Play View (Gameplay)
  const sceneBg = getSceneBackground(currentScene?.background);

  return (
    <div className="relative w-full h-screen overflow-hidden bg-slate-950 flex items-center justify-center select-none">
      {/* Responsive Stage Container (Fluid or 16:9 Cinema Mode) */}
      <div
        className={`relative w-full h-full overflow-hidden flex flex-col justify-between transition-all duration-500 ${
          stageAspectMode === 'cinema'
            ? 'max-w-6xl max-h-[92vh] aspect-[16/9] rounded-2xl border border-slate-800 shadow-[0_0_60px_rgba(0,0,0,0.9)] my-auto'
            : 'max-w-none max-h-none rounded-none border-0'
        } ${isPacMode ? 'cursor-pointer' : ''}`}
      >
        {/* Layer 0: Background Base Graphic (Image / GIF / Video) */}
        <div className="absolute inset-0 z-0 overflow-hidden">
          {currentScene?.backgroundType === 'video' ? (
            <video
              src={sceneBg}
              autoPlay
              loop
              muted
              playsInline
              className="w-full h-full object-cover transition-all duration-700 filter brightness-90"
              onError={(e) => {
                // Graceful fallback to default image if video fails
                (e.target as HTMLElement).style.display = 'none';
              }}
            />
          ) : (
            <img
              src={sceneBg}
              alt={currentScene?.title || 'Cenário'}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover transition-all duration-700 filter brightness-90"
              onError={(e) => {
                (e.target as HTMLImageElement).src = ASSET_MANSION;
              }}
            />
          )}
          {/* Subtle atmosphere gradient scrim */}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/25 to-slate-950/40 pointer-events-none" />
        </div>

        {/* Layer 1: Weather & Atmospheric Effects with Alpha Channels */}
        <WeatherLayer effect={currentScene?.weatherEffect} />

        {/* Layer 2: Custom Alpha Layers (PNG, GIF, Video WebM) */}
        <StageLayerRenderer layers={currentScene?.customLayers} />

        {/* Layer 3: Multiple Characters on Stage with Active Speaker Highlighting */}
        {!isUiHidden && (
          <StageCharacters
            charactersOnStage={currentScene?.charactersOnStage}
            currentDialogue={currentDialogue}
            cameraEffect={currentDialogue?.cameraEffect}
          />
        )}

        {/* Layer 4: Interactive Point & Click Hotspots (PAC Mode) */}
        {isPacMode && !isUiHidden && (
          <div className="absolute inset-0 z-20 pointer-events-auto">
            {(currentScene?.hotspots || []).map((hotspot) => {
              // If already triggered and consumed once, don't render
              if (hotspot.consumedOnce && triggeredHotspots.includes(hotspot.id)) {
                return null;
              }

              const radiusPx = hotspot.radius || 36;

              return (
                <div
                  key={hotspot.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleTriggerHotspot(hotspot);
                  }}
                  style={{
                    left: `${hotspot.x}%`,
                    top: `${hotspot.y}%`,
                    width: `${radiusPx * 2}px`,
                    height: `${radiusPx * 2}px`,
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full cursor-pointer group flex items-center justify-center select-none"
                  title={difficulty === 'hard' ? undefined : hotspot.title}
                >
                  {/* Glowing Circle appearing smoothly on hover and disappearing on leave (suppressed in Hard Mode) */}
                  {difficulty !== 'hard' && (
                    <div
                      className="absolute inset-0 rounded-full border-2 border-amber-300 bg-amber-400/25 shadow-[0_0_28px_rgba(251,191,36,0.95),inset_0_0_12px_rgba(251,191,36,0.6)] opacity-0 scale-75 group-hover:opacity-100 group-hover:scale-100 transition-all duration-300 ease-out pointer-events-none flex items-center justify-center"
                    >
                      {/* Pulsing beacon dot */}
                      <div className="w-2.5 h-2.5 rounded-full bg-amber-300 shadow-[0_0_8px_rgba(251,191,36,1)] animate-ping" />

                      {/* Hover Title Tooltip */}
                      <div className="absolute -top-9 left-1/2 -translate-x-1/2 bg-slate-950/95 border border-amber-400/80 text-amber-300 px-2.5 py-1 rounded-md text-[11px] font-semibold tracking-wide whitespace-nowrap shadow-2xl flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none z-30">
                        <Sparkles className="w-3 h-3 text-amber-400" />
                        <span>{hotspot.title}</span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Floating Variable Change Notification */}
        {floatingNotification && (
          <div className="absolute top-20 left-1/2 -translate-x-1/2 z-50 animate-bounce bg-slate-900/95 border border-amber-500/50 text-amber-300 px-5 py-2.5 rounded-full shadow-2xl text-xs font-semibold tracking-wide backdrop-blur-md flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400" />
            <span>{floatingNotification}</span>
          </div>
        )}

        {/* Floating PAC Observation / Inspection Speech Modal */}
        {activeObservation && (
          <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-40 w-full max-w-xl px-4 animate-fadeIn">
            <div className="bg-slate-900/95 border-2 border-amber-500/80 rounded-2xl p-5 shadow-[0_0_40px_rgba(0,0,0,0.9)] backdrop-blur-md relative">
              <div className="absolute -top-3.5 left-5 bg-amber-500 text-slate-950 font-bold px-3 py-0.5 rounded-full text-xs uppercase tracking-wider shadow-md flex items-center gap-1.5">
                <Sparkles className="w-3 h-3" />
                <span>{activeObservation.speaker || activeObservation.title}</span>
              </div>

              <div className="mt-1 space-y-3">
                <p className="text-base text-slate-100 leading-relaxed font-normal">
                  {activeObservation.text}
                </p>

                <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs">
                  <span className="text-[11px] text-slate-400">
                    Ponto Inspecionado: <strong className="text-amber-300">{activeObservation.title}</strong>
                  </span>

                  <div className="flex items-center gap-2">
                    {activeObservation.targetSceneId ? (
                      <button
                        onClick={() => {
                          const target = activeObservation.targetSceneId!;
                          setActiveObservation(null);
                          transitionToScene(target);
                        }}
                        className="py-1.5 px-3.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-xl transition-colors flex items-center gap-1.5 shadow-md"
                      >
                        <span>Acessar Passagem</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <button
                        onClick={() => setActiveObservation(null)}
                        className="py-1.5 px-3.5 bg-slate-800 hover:bg-slate-700 text-white font-medium text-xs rounded-xl transition-colors"
                      >
                        Entendido
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Top HUD Bar */}
        {!isUiHidden && (
          <div className="relative z-30 flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 bg-gradient-to-b from-slate-950/95 via-slate-950/70 to-transparent">
            {/* Scene Title & Navigation */}
            <div className="flex items-center gap-2 sm:gap-3">
              <button
                onClick={() => setViewMode('TITLE')}
                className="p-2 text-slate-400 hover:text-white bg-slate-900/80 hover:bg-slate-800 rounded-xl border border-slate-700/60 transition-colors"
                title="Voltar ao Menu"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="flex flex-col">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] sm:text-xs text-amber-400 font-semibold tracking-wider uppercase">
                    {project.title}
                  </span>
                  {currentScene?.weatherEffect && currentScene.weatherEffect !== 'none' && (
                    <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-sky-300 bg-sky-950/60 border border-sky-800/40 px-1.5 py-0.2 rounded font-mono capitalize">
                      <CloudRain className="w-3 h-3 text-sky-400" />
                      <span>{currentScene.weatherEffect}</span>
                    </span>
                  )}
                  {isPacMode && (
                    <span className="inline-flex items-center gap-1 text-[10px] text-amber-300 bg-amber-950/70 border border-amber-500/40 px-1.5 py-0.2 rounded font-mono">
                      <MousePointer className="w-3 h-3 text-amber-400" />
                      <span>Point & Click</span>
                    </span>
                  )}
                  {difficulty === 'hard' ? (
                    <span
                      className="inline-flex items-center gap-1 text-[10px] text-rose-300 bg-rose-950/70 border border-rose-500/40 px-1.5 py-0.2 rounded font-mono font-medium"
                      title="Modo Difícil ativo (sem pistas visuais)"
                    >
                      <span>🔴</span>
                      <span>Difícil</span>
                    </span>
                  ) : (
                    <span
                      className="inline-flex items-center gap-1 text-[10px] text-emerald-300 bg-emerald-950/70 border border-emerald-500/40 px-1.5 py-0.2 rounded font-mono font-medium"
                      title="Modo Fácil ativo"
                    >
                      <span>🟢</span>
                      <span>Fácil</span>
                    </span>
                  )}
                </div>
                <h3 className="text-xs sm:text-sm font-semibold text-white truncate max-w-[140px] sm:max-w-xs md:max-w-md">
                  {currentScene?.title}
                </h3>
              </div>
            </div>

            {/* Quick HUD Controls */}
            <div className="flex items-center gap-1 sm:gap-2">
              {/* Aspect Ratio Toggle (Fluid vs 16:9 Cinema) */}
              <button
                onClick={() => setStageAspectMode((p) => (p === 'fluid' ? 'cinema' : 'fluid'))}
                className="p-2 rounded-xl text-xs font-medium bg-slate-900/80 text-slate-300 border border-slate-700/60 hover:text-white transition-colors"
                title={stageAspectMode === 'fluid' ? 'Ativar Modo Cinema 16:9' : 'Ativar Modo Tela Cheia'}
              >
                {stageAspectMode === 'fluid' ? <Tv className="w-4 h-4 text-amber-400" /> : <Maximize2 className="w-4 h-4 text-sky-400" />}
              </button>

              <button
                onClick={() => setShowAttributesSheet((p) => !p)}
                className={`p-2 rounded-xl text-xs font-medium border transition-colors flex items-center gap-1.5 ${
                  showAttributesSheet
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                    : 'bg-slate-900/80 text-slate-300 border-slate-700/60 hover:text-white'
                }`}
                title="Atributos e Variáveis do Jogador"
              >
                <BarChart3 className="w-4 h-4" />
                <span className="hidden sm:inline">Atributos</span>
              </button>

              <button
                onClick={handleQuickSave}
                className="p-2 rounded-xl text-xs font-medium bg-slate-900/80 text-slate-300 border border-slate-700/60 hover:text-white transition-colors flex items-center gap-1"
                title="Salvar Rápido (Slot 1)"
              >
                <Save className="w-4 h-4" />
                <span className="hidden md:inline">Salvar</span>
              </button>

              <button
                onClick={handleQuickLoad}
                className="p-2 rounded-xl text-xs font-medium bg-slate-900/80 text-slate-300 border border-slate-700/60 hover:text-white transition-colors flex items-center gap-1"
                title="Carregar Rápido (Slot 1)"
              >
                <RotateCcw className="w-4 h-4" />
                <span className="hidden md:inline">Carregar</span>
              </button>

              <button
                onClick={() => setShowBacklog(true)}
                className="p-2 rounded-xl text-xs font-medium bg-slate-900/80 text-slate-300 border border-slate-700/60 hover:text-white transition-colors flex items-center gap-1"
                title="Histórico de Diálogos (L)"
              >
                <History className="w-4 h-4" />
                <span className="hidden md:inline">Histórico</span>
              </button>

              <button
                onClick={() => setIsAutoPlay((p) => !p)}
                className={`p-2 rounded-xl text-xs font-medium border transition-colors flex items-center gap-1 ${
                  isAutoPlay
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/60'
                    : 'bg-slate-900/80 text-slate-300 border-slate-700/60 hover:text-white'
                }`}
                title="Avanço Automático (A)"
              >
                <Play className="w-4 h-4" />
                <span className="hidden lg:inline">Auto</span>
              </button>

              <button
                onClick={() => setIsFastForward((p) => !p)}
                className={`p-2 rounded-xl text-xs font-medium border transition-colors flex items-center gap-1 ${
                  isFastForward
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/60'
                    : 'bg-slate-900/80 text-slate-300 border-slate-700/60 hover:text-white'
                }`}
                title="Pular Texto (Skip)"
              >
                <FastForward className="w-4 h-4" />
                <span className="hidden lg:inline">Pular</span>
              </button>

              <button
                onClick={toggleMute}
                className="p-2 rounded-xl bg-slate-900/80 text-slate-300 border border-slate-700/60 hover:text-white transition-colors"
                title="Ligar/Desligar Som"
              >
                {isMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
              </button>

              <button
                onClick={() => setIsUiHidden(true)}
                className="p-2 rounded-xl bg-slate-900/80 text-slate-300 border border-slate-700/60 hover:text-white transition-colors"
                title="Ocultar Interface (H)"
              >
                <EyeOff className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Button to restore UI when hidden */}
        {isUiHidden && (
          <button
            onClick={() => setIsUiHidden(false)}
            className="absolute top-4 right-4 z-50 p-2.5 rounded-full bg-slate-950/80 text-white border border-slate-700 shadow-xl hover:bg-slate-900 transition-colors flex items-center gap-1.5 text-xs font-semibold"
          >
            <Eye className="w-4 h-4" />
            <span>Restaurar Interface</span>
          </button>
        )}

      {/* Bottom Area: Choices and Dialogue Box */}
      {!isUiHidden && (
        <div className="relative z-30 max-w-4xl w-full mx-auto px-4 pb-6 pt-2 flex flex-col gap-3">
          {/* Choices Overlay (Appears when at the end of dialogues or in PAC mode when choices exist) */}
          {((isEndOfDialogues || (isPacMode && pacDialogueDismissed)) && currentScene?.choices && currentScene.choices.length > 0) && (
            <div className="flex flex-col gap-2.5 animate-fadeIn mb-2">
              <div className="text-center text-xs font-semibold tracking-wider uppercase text-amber-400 drop-shadow">
                {isPacMode ? 'Caminhos & Ações Disponíveis' : 'Faça sua escolha para prosseguir'}
              </div>
              <div className="grid grid-cols-1 gap-2.5">
                {currentScene.choices.map((choice) => {
                  const isEnabled = checkChoiceCondition(choice);
                  return (
                    <button
                      key={choice.id}
                      onClick={() => handleSelectChoice(choice)}
                      disabled={!isEnabled}
                      className={`group w-full p-4 rounded-xl border text-left transition-all duration-200 flex items-center justify-between gap-3 ${
                        isEnabled
                          ? 'bg-slate-900/90 hover:bg-slate-800/95 border-slate-700 hover:border-amber-500/80 shadow-lg hover:shadow-amber-500/10 cursor-pointer'
                          : 'bg-slate-950/80 border-slate-800 text-slate-500 cursor-not-allowed opacity-60'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-6 h-6 rounded-md flex items-center justify-center text-xs shrink-0 font-bold ${
                            isEnabled
                              ? 'bg-amber-500/20 text-amber-400 group-hover:bg-amber-400 group-hover:text-black'
                              : 'bg-slate-800 text-slate-500'
                          }`}
                        >
                          {isEnabled ? <ChevronRight className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                        </div>
                        <span className={`text-sm sm:text-base font-medium ${isEnabled ? 'text-slate-100 group-hover:text-white' : 'text-slate-500'}`}>
                          {choice.text}
                        </span>
                      </div>

                      {/* Preview effects or lock reason */}
                      <div className="flex items-center gap-2">
                        {choice.requiredItemId && !inventory.includes(choice.requiredItemId) && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded text-rose-300 bg-rose-950/80 border border-rose-800/40 flex items-center gap-1">
                            <Lock className="w-3 h-3" />
                            <span>
                              {choice.requiredItemFailedMessage ||
                                `Requer: ${(project.items || []).find((i) => i.id === choice.requiredItemId)?.name || 'Item Especial'}`}
                            </span>
                          </span>
                        )}

                        {choice.itemRewards && choice.itemRewards.length > 0 && isEnabled && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded text-emerald-300 bg-emerald-950/60 border border-emerald-800/40">
                            🎁 Recompensa
                          </span>
                        )}

                        {choice.previewEffectText && difficulty !== 'hard' && (
                          <span
                            className={`text-xs font-medium px-2 py-0.5 rounded ${
                              isEnabled
                                ? 'text-amber-300 bg-amber-950/50 border border-amber-800/40'
                                : 'text-slate-500 bg-slate-900'
                            }`}
                          >
                            {choice.previewEffectText}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* If in PAC mode and dialogue is dismissed: show minimal floating helper bar */}
          {isPacMode && pacDialogueDismissed ? (
            <div className="flex items-center justify-between bg-slate-950/90 border border-slate-800/80 px-4 py-2.5 rounded-xl backdrop-blur-md shadow-lg text-xs">
              <div className="flex items-center gap-2 text-amber-300 font-medium">
                <MousePointer className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
                <span>Modo Point & Click: Passe o cursor sobre o cenário para encontrar pontos interativos.</span>
              </div>
              {currentDialogue && (
                <button
                  onClick={() => setPacDialogueDismissed(false)}
                  className="text-[11px] font-semibold text-slate-300 hover:text-white bg-slate-900 hover:bg-slate-800 px-3 py-1 rounded-lg transition-colors border border-slate-700"
                >
                  Ver Fala Inicial
                </button>
              )}
            </div>
          ) : (
            /* Main Dialogue Box */
            <div
              onClick={handleAdvanceDialogue}
              className="group cursor-pointer relative bg-slate-900/95 hover:bg-slate-900 border border-slate-700/80 hover:border-slate-600 rounded-2xl p-5 sm:p-6 shadow-2xl backdrop-blur-md transition-colors"
            >
              {/* Speaker Nameplate */}
              {currentDialogue?.speaker && (
                <div className="absolute -top-3.5 left-6 bg-amber-500 text-slate-950 font-bold px-4 py-0.5 rounded-full text-xs tracking-wide uppercase shadow-md flex items-center gap-1.5">
                  <span>{currentDialogue.speaker}</span>
                  {currentDialogue.expression && (
                    <span className="text-[10px] font-normal opacity-80">({currentDialogue.expression})</span>
                  )}
                </div>
              )}

              {/* Dialogue Prose */}
              <div className="mt-2 min-h-[4.5rem] flex flex-col justify-between">
                <p className="text-base sm:text-lg text-slate-100 leading-relaxed font-normal">
                  {displayedText}
                  {isTyping && <span className="inline-block w-1.5 h-4 ml-1 bg-amber-400 animate-pulse" />}
                </p>

                {/* Advance Hint & PAC Exploration Button */}
                <div className="flex items-center justify-between mt-3 pt-2 border-t border-slate-800/60 text-xs text-slate-400 select-none">
                  <span className="text-[11px] text-slate-400">
                    {isEndOfDialogues && currentScene?.choices?.length ? 'Escolha uma opção acima' : 'Clique ou pressione [Espaço] para avançar'}
                  </span>

                  <div className="flex items-center gap-3">
                    {isPacMode && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setPacDialogueDismissed(true);
                        }}
                        className="py-1 px-3 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-lg transition-colors flex items-center gap-1 shadow-sm"
                      >
                        <span>Explorar Cenário (PAC)</span>
                        <MousePointer className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <span className="font-mono text-slate-400">
                      {dialogueIndex + 1}/{currentScene?.dialogues.length || 1}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Interactive Inventory & Attributes Footer HUD */}
      {!isUiHidden && (
        <InventoryFooter
          project={project}
          inventory={inventory}
          variables={variables}
          onUseItem={handleUseItem}
          onCombineItems={handleCombineItems}
          onOpenAttributesModal={() => setShowAttributesSheet(true)}
        />
      )}
      </div>

      {/* Attributes Sheet Drawer */}
      {showAttributesSheet && (
        <div className="fixed inset-y-0 right-0 z-50 w-80 bg-slate-900/95 border-l border-slate-800 p-6 shadow-2xl backdrop-blur-md flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-amber-400" />
                <h3 className="text-sm font-semibold text-white">Atributos do Protagonista</h3>
              </div>
              <button
                onClick={() => setShowAttributesSheet(false)}
                className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              {project.variables.length === 0 ? (
                <div className="text-xs text-slate-400 text-center py-8">
                  Nenhuma variável configurada neste jogo.
                </div>
              ) : (
                project.variables.map((v) => {
                  const val = variables[v.key] ?? v.initialValue;
                  const min = v.min ?? 0;
                  const max = v.max ?? 10;
                  const range = max - min;
                  const percentage = Math.max(0, Math.min(100, ((val - min) / (range || 1)) * 100));

                  return (
                    <div key={v.id} className="p-3 bg-slate-950/60 rounded-xl border border-slate-800">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-medium text-slate-200">{v.name}</span>
                        <span className="font-mono text-xs font-bold text-amber-400">{val}</span>
                      </div>
                      {v.description && (
                        <p className="text-[11px] text-slate-400 mb-2">{v.description}</p>
                      )}
                      {/* Bar indicator */}
                      <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-amber-400 transition-all duration-300"
                          style={{ width: `${percentage}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-800 text-[11px] text-slate-400 text-center">
            Suas decisões influenciam diretamente estas métricas e determinam o desfecho da história.
          </div>
        </div>
      )}

      {/* Backlog Modal */}
      {showBacklog && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full max-h-[80vh] flex flex-col shadow-2xl">
            <div className="flex items-center justify-between p-5 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-amber-400" />
                <h3 className="text-sm font-semibold text-white">Histórico de Diálogos (Backlog)</h3>
              </div>
              <button
                onClick={() => setShowBacklog(false)}
                className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {history.length === 0 ? (
                <div className="text-center text-xs text-slate-500 py-12">
                  Nenhum diálogo registrado ainda.
                </div>
              ) : (
                history.map((item, idx) => (
                  <div key={idx} className="border-b border-slate-800/60 pb-3">
                    <span className="text-xs font-semibold text-amber-400">{item.speaker}</span>
                    <p className="text-sm text-slate-200 mt-0.5 leading-relaxed">{item.text}</p>
                  </div>
                ))
              )}
            </div>

            <div className="p-4 border-t border-slate-800 flex justify-end">
              <button
                onClick={() => setShowBacklog(false)}
                className="px-4 py-2 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      {renderSavesModal()}
      {renderSettingsModal()}
      {renderEndingsModal()}
    </div>
  );

  // Helper Modal: Save & Load Slots
  function renderSavesModal() {
    if (viewMode !== 'SAVES_MODAL') return null;
    const slots = getSaveSlots(project.id);

    return (
      <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-xl w-full p-6 shadow-2xl">
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-amber-400" />
              <h3 className="text-sm font-semibold text-white">Carregar Jogo Salvo</h3>
            </div>
            <button
              onClick={() => setViewMode('TITLE')}
              className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-3 max-h-[60vh] overflow-y-auto">
            {[1, 2, 3].map((slotNum) => {
              const save = slots.find((s) => s.slotNumber === slotNum);
              return (
                <div
                  key={slotNum}
                  className="p-4 rounded-xl border border-slate-800 bg-slate-950/50 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-lg bg-slate-800 text-amber-400 font-mono font-bold text-xs flex items-center justify-center">
                      0{slotNum}
                    </span>
                    <div>
                      {save ? (
                        <>
                          <div className="text-sm font-medium text-slate-200">{save.sceneTitle}</div>
                          <div className="text-xs text-slate-500">
                            Salvo em {new Date(save.timestamp).toLocaleString('pt-BR')}
                          </div>
                        </>
                      ) : (
                        <div className="text-xs text-slate-500 italic">Slot Vazio</div>
                      )}
                    </div>
                  </div>

                  {save && (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => loadSaveState(save)}
                        className="px-3 py-1.5 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors flex items-center gap-1"
                      >
                        <Play className="w-3 h-3 fill-slate-950" />
                        <span>Carregar</span>
                      </button>
                      <button
                        onClick={() => {
                          deleteSaveSlot(project.id, slotNum);
                          setFloatingNotification(`Slot ${slotNum} apagado`);
                        }}
                        className="p-1.5 text-slate-500 hover:text-rose-400 rounded-lg hover:bg-slate-800 transition-colors"
                        title="Excluir salvamento"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="pt-4 mt-4 border-t border-slate-800 flex justify-end">
            <button
              onClick={() => setViewMode('TITLE')}
              className="px-4 py-2 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors"
            >
              Voltar
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Helper Modal: Settings
  function renderSettingsModal() {
    if (viewMode !== 'SETTINGS_MODAL') return null;

    return (
      <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl">
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-amber-400" />
              <h3 className="text-sm font-semibold text-white">Configurações de Reprodução</h3>
            </div>
            <button
              onClick={() => setViewMode('TITLE')}
              className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1">
                <span>Velocidade do Texto</span>
                <span className="font-mono text-amber-400">{settings.textSpeed} ms</span>
              </div>
              <input
                type="range"
                min="8"
                max="60"
                step="2"
                value={settings.textSpeed}
                onChange={(e) => setSettings({ ...settings, textSpeed: Number(e.target.value) })}
                className="w-full accent-amber-500"
              />
              <div className="flex justify-between text-[10px] text-slate-500">
                <span>Muito Rápido</span>
                <span>Calmo</span>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1">
                <span>Volume da Música (BGM)</span>
                <span className="font-mono text-amber-400">{Math.round(settings.bgmVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={settings.bgmVolume}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setSettings({ ...settings, bgmVolume: val });
                  audioEngine.setVolumes(val, settings.sfxVolume);
                }}
                className="w-full accent-amber-500"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1">
                <span>Volume dos Efeitos (SFX)</span>
                <span className="font-mono text-amber-400">{Math.round(settings.sfxVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={settings.sfxVolume}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setSettings({ ...settings, sfxVolume: val });
                  audioEngine.setVolumes(settings.bgmVolume, val);
                }}
                className="w-full accent-amber-500"
              />
            </div>

            {/* Difficulty Setting */}
            <div className="pt-2 border-t border-slate-800">
              <div className="flex justify-between text-xs text-slate-300 mb-2">
                <span className="flex items-center gap-1.5 font-medium">
                  <Gauge className="w-3.5 h-3.5 text-amber-400" />
                  Dificuldade do Jogo
                </span>
                <span className="font-semibold text-slate-200">
                  {difficulty === 'hard' ? '🔴 Difícil' : '🟢 Fácil'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDifficulty('easy');
                    audioEngine.playSfx('choice');
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors border ${
                    difficulty === 'easy'
                      ? 'bg-emerald-600 text-white border-emerald-500 shadow-sm'
                      : 'bg-slate-800/80 text-slate-400 border-slate-700/60 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <span>🟢</span>
                  <span>Fácil</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDifficulty('hard');
                    audioEngine.playSfx('choice');
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors border ${
                    difficulty === 'hard'
                      ? 'bg-rose-600 text-white border-rose-500 shadow-sm'
                      : 'bg-slate-800/80 text-slate-400 border-slate-700/60 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <span>🔴</span>
                  <span>Difícil</span>
                </button>
              </div>
              <p className="text-[10px] text-slate-400 mt-1.5">
                {difficulty === 'hard'
                  ? 'No modo difícil, pistas visuais (círculos brilhantes do PAC) e prévias de atributos são ocultadas.'
                  : 'No modo fácil, círculos brilhantes e previsão de atributos nas escolhas ficam visíveis.'}
              </p>
            </div>
          </div>

          <div className="pt-4 mt-6 border-t border-slate-800 flex justify-end">
            <button
              onClick={() => setViewMode('TITLE')}
              className="px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors"
            >
              Salvar & Fechar
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Helper Modal: Endings Gallery
  function renderEndingsModal() {
    if (viewMode !== 'ENDINGS_GALLERY') return null;

    return (
      <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full p-6 shadow-2xl">
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-400" />
              <h3 className="text-sm font-semibold text-white">
                Galeria de Finais ({unlockedEndings.length}/{project.endings.length})
              </h3>
            </div>
            <button
              onClick={() => setViewMode('TITLE')}
              className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[60vh] overflow-y-auto">
            {project.endings.map((ending) => {
              const isUnlocked = unlockedEndings.includes(ending.id);
              return (
                <div
                  key={ending.id}
                  className={`p-4 rounded-xl border transition-all ${
                    isUnlocked
                      ? 'bg-slate-950/70 border-amber-500/40 shadow-sm'
                      : 'bg-slate-950/30 border-slate-800/80 opacity-60'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-2">
                    <span className={`w-2 h-2 rounded-full ${isUnlocked ? 'bg-amber-400' : 'bg-slate-700'}`} />
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      {isUnlocked ? ending.type : 'Bloqueado'}
                    </span>
                  </div>

                  <h4 className="text-sm font-semibold text-white mb-1">
                    {isUnlocked ? ending.title : '??? Final Oculto'}
                  </h4>

                  <p className="text-xs text-slate-400 line-clamp-3">
                    {isUnlocked
                      ? ending.description
                      : 'Jogue tomando decisões diferentes nas bifurcações para desbloquear este desfecho.'}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="pt-4 mt-4 border-t border-slate-800 flex justify-end">
            <button
              onClick={() => setViewMode('TITLE')}
              className="px-4 py-2 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors"
            >
              Voltar ao Menu
            </button>
          </div>
        </div>
      </div>
    );
  }
};
