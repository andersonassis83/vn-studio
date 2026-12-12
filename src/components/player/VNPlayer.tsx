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
  VNPlaytestStartTarget,
  VNSceneTransition,
  VNDialogueBoxStyle,
  VNActiveFxState,
  MANUAL_SAVE_SLOT_COUNT,
  AUTOSAVE_SLOT_NUMBER,
  CURRENT_SCHEMA_VERSION,
} from '../../types/vn';
import { audioEngine } from '../../utils/audioEngine';
import {
  PRESET_BACKGROUNDS,
  ASSET_MANSION,
} from '../../utils/fallbackRegistry';
import {
  getSaveSlots,
  saveGameSlot,
  saveAutosave,
  deleteSaveSlot,
  formatPlayTime,
  sanitizeSaveThumbnail,
  getUnlockedEndings,
  recordUnlockedEnding,
  getUnlockedCGs,
  recordUnlockedCG,
  clearUnlockedGalleries,
} from '../../utils/storage';
import {
  interpolateVariables,
  evaluateChoiceLock,
  evaluateSceneChoices,
  shouldDisplayDialogue,
  buildInitialVariables,
  applyVariableEffects,
  findNextDisplayableDialogueIndex,
  isVariableVisibleToPlayer,
  resolveEndingForScene,
  applyUseItem,
  applyCombineItems,
  applyChoiceEffects,
  applyHotspotEffects,
  evaluateHotspotState,
  resolveFxState,
  resolveEffectiveSceneFx,
  getLightingOverlayStyle,
  resolvePacSceneStatus,
} from '../../utils/storyUtils';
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
  CloudRain,
  MousePointer,
  Gauge,
  Undo2,
  Bug,
  Image as ImageIcon,
  Plus,
  Minus,
  AlertTriangle,
  Trash2,
  Clock,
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
  initialTestTarget?: VNPlaytestStartTarget;
  isEditorPlaytest?: boolean;
}

interface RollbackSnapshot {
  sceneId: string;
  dialogueIndex: number;
  variables: Record<string, number>;
  inventory: string[];
  triggeredHotspots: string[];
  completedDialogueIds: string[];
  visitedSceneIds: string[];
  activeFx?: VNActiveFxState;
  history: Array<{ speaker: string; text: string }>;
}

export const VNPlayer: React.FC<VNPlayerProps> = ({
  project,
  onExit,
  onOpenEditor,
  initialTestTarget,
  isEditorPlaytest = false,
}) => {
  // Navigation / View modes
  const [viewMode, setViewMode] = useState<
    'STUDIO_INTRO' | 'TITLE' | 'PLAYING' | 'ENDING' | 'SAVES_MODAL' | 'SETTINGS_MODAL' | 'ENDINGS_GALLERY'
  >(() => {
    if (initialTestTarget) return 'PLAYING';
    return project.titleScreen?.studioIntro?.enabled !== false ? 'STUDIO_INTRO' : 'TITLE';
  });

  // Game state
  const [currentSceneId, setCurrentSceneId] = useState<string>(
    initialTestTarget?.sceneId || project.initialSceneId || project.scenes[0]?.id || ''
  );
  const [dialogueIndex, setDialogueIndex] = useState<number>(() => {
    const startSceneId = initialTestTarget?.sceneId || project.initialSceneId || project.scenes[0]?.id || '';
    const startScene = project.scenes.find((s) => s.id === startSceneId) || project.scenes[0];
    const startVars = buildInitialVariables(project);
    const firstValid = findNextDisplayableDialogueIndex(
      startScene,
      initialTestTarget?.dialogueIndex ?? 0,
      startVars,
      []
    );
    return firstValid >= 0 ? firstValid : (initialTestTarget?.dialogueIndex ?? 0);
  });
  const [variables, setVariables] = useState<Record<string, number>>(() =>
    initialTestTarget ? buildInitialVariables(project) : {}
  );
  const [inventory, setInventory] = useState<string[]>([]);
  const [history, setHistory] = useState<Array<{ speaker: string; text: string }>>([]);
  const [activeEnding, setActiveEnding] = useState<VNEnding | null>(null);
  const [rollbackStack, setRollbackStack] = useState<RollbackSnapshot[]>([]);
  const skipDialogueEffectsRef = useRef<boolean>(false);

  // Typewriter state
  const [displayedText, setDisplayedText] = useState<string>('');
  const [isTyping, setIsTyping] = useState<boolean>(false);
  const typewriterTimerRef = useRef<number | null>(null);
  const choicesGuardUntilRef = useRef<number>(0);

  // Player UI state
  const [isUiHidden, setIsUiHidden] = useState<boolean>(false);
  const [isAutoPlay, setIsAutoPlay] = useState<boolean>(false);
  const [isFastForward, setIsFastForward] = useState<boolean>(false);
  const [showBacklog, setShowBacklog] = useState<boolean>(false);
  const [showAttributesSheet, setShowAttributesSheet] = useState<boolean>(false);
  const [showDebugHud, setShowDebugHud] = useState<boolean>(false);
  const [floatingNotification, setFloatingNotification] = useState<string | null>(null);
  const [unlockedEndings, setUnlockedEndings] = useState<string[]>([]);
  const [unlockedCGs, setUnlockedCGs] = useState<string[]>([]);
  const [galleryTab, setGalleryTab] = useState<'endings' | 'cgs'>('endings');
  const [confirmClearGallery, setConfirmClearGallery] = useState<boolean>(false);
  const [, setSavesRevision] = useState<number>(0);
  const [savesModalMode, setSavesModalMode] = useState<'save' | 'load'>('load');
  const [savesReturnViewMode, setSavesReturnViewMode] = useState<'TITLE' | 'PLAYING'>('TITLE');
  const [confirmSaveAction, setConfirmSaveAction] = useState<{
    type: 'overwrite' | 'delete';
    slotNumber: number;
  } | null>(null);
  const playTimeSecondsRef = useRef<number>(0);
  const [playtestNoticeDismissed, setPlaytestNoticeDismissed] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(audioEngine.getIsMuted());
  const [stageAspectMode, setStageAspectMode] = useState<'fluid' | 'cinema'>('fluid');
  const [sceneTransitionAnim, setSceneTransitionAnim] = useState<string>('');
  const [sceneRenderKey, setSceneRenderKey] = useState<number>(0);

  // Game Difficulty: 'easy' vs 'hard' (suppressed glowing circles & attribute hints)
  const [difficulty, setDifficulty] = useState<VNDifficultyMode>(
    project.titleScreen?.defaultDifficulty || 'easy'
  );

  // Point and Click (PAC) & revisitation state
  const [triggeredHotspots, setTriggeredHotspots] = useState<string[]>([]);
  const [completedDialogueIds, setCompletedDialogueIds] = useState<string[]>([]);
  const [visitedSceneIds, setVisitedSceneIds] = useState<string[]>([]);
  const [activeFx, setActiveFx] = useState<VNActiveFxState | undefined>(undefined);
  const [fxNowMs, setFxNowMs] = useState<number>(() => Date.now());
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

  // Load unlocked endings & CGs on mount
  useEffect(() => {
    setUnlockedEndings(getUnlockedEndings(project.id));
    setUnlockedCGs(getUnlockedCGs(project.id));
  }, [project.id]);

  // Track active gameplay duration (pauses on title, modals, ending, or background tab)
  useEffect(() => {
    if (viewMode !== 'PLAYING') return;
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      playTimeSecondsRef.current += 1;
    }, 1000);
    return () => window.clearInterval(timer);
  }, [viewMode]);

  // Sync playtest target if invoked dynamically
  useEffect(() => {
    if (initialTestTarget) {
      const freshVars = buildInitialVariables(project);
      const targetScene =
        project.scenes.find((s) => s.id === initialTestTarget.sceneId) || project.scenes[0];
      const firstValidIdx = findNextDisplayableDialogueIndex(
        targetScene,
        initialTestTarget.dialogueIndex ?? 0,
        freshVars,
        []
      );
      setVariables(freshVars);
      setInventory([]);
      setTriggeredHotspots([]);
      setCompletedDialogueIds([]);
      setVisitedSceneIds([]);
      setActiveFx(undefined);
      setHistory([]);
      setRollbackStack([]);
      setActiveEnding(null);
      setActiveObservation(null);
      setPacDialogueDismissed(false);
      setPlaytestNoticeDismissed(false);
      setCurrentSceneId(initialTestTarget.sceneId);
      setDialogueIndex(firstValidIdx >= 0 ? firstValidIdx : (initialTestTarget.dialogueIndex ?? 0));
      setViewMode('PLAYING');
    }
  }, [initialTestTarget, project]);

  // Current scene lookup
  const currentScene: VNScene | undefined = useMemo(() => {
    return project.scenes.find((s) => s.id === currentSceneId) || project.scenes[0];
  }, [project.scenes, currentSceneId]);

  const isPacMode = currentScene?.mode === 'point_and_click';
  const isNvlMode = currentScene?.dialogueMode === 'nvl';
  const uiStyle: VNDialogueBoxStyle = project.titleScreen?.uiStyle || 'glass';
  const showInventoryFooter = project.settings?.showInventoryFooter !== false;
  const autosaveEnabled = project.settings?.autosaveEnabled !== false;

  // Record collectible CG when entering scene
  useEffect(() => {
    if (viewMode === 'PLAYING' && currentScene?.isCollectibleCG) {
      const res = recordUnlockedCG(project.id, currentScene.id);
      setUnlockedCGs(getUnlockedCGs(project.id));
      if (!res.ok && res.error) {
        setFloatingNotification(res.error);
        setTimeout(() => setFloatingNotification(null), 4000);
      }
    }
  }, [viewMode, currentScene, project.id]);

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

  // Auto-expire temporary FX directives based on durationMs
  useEffect(() => {
    if (!activeFx?.expiresAt) return;
    const remaining = activeFx.expiresAt - Date.now();
    if (remaining <= 0) {
      setActiveFx(undefined);
      return;
    }
    const timer = window.setTimeout(() => {
      setFxNowMs(Date.now());
      setActiveFx((prev) => (prev?.expiresAt && prev.expiresAt <= Date.now() ? undefined : prev));
    }, remaining + 20);
    return () => window.clearTimeout(timer);
  }, [activeFx?.expiresAt]);

  // Effective FX state for rendering
  const effectiveFx = useMemo(
    () => resolveEffectiveSceneFx(currentScene, activeFx, fxNowMs),
    [currentScene, activeFx, fxNowMs]
  );

  const lightingOverlay = useMemo(
    () =>
      getLightingOverlayStyle(
        effectiveFx.lighting,
        effectiveFx.lightingColor,
        effectiveFx.lightingOpacity
      ),
    [effectiveFx.lighting, effectiveFx.lightingColor, effectiveFx.lightingOpacity]
  );

  // Effective background and BGM considering mid-scene overrides up to dialogueIndex
  const effectiveBackgroundKey = useMemo(() => {
    if (!currentScene) return undefined;
    let bg = currentScene.background;
    const isRevisit = visitedSceneIds.includes(currentScene.id);
    const repeatIntro = currentScene.pacStates?.repeatIntroOnRevisit === true;
    for (let i = 0; i <= dialogueIndex && i < (currentScene.dialogues || []).length; i++) {
      const d = currentScene.dialogues[i];
      if (
        d &&
        shouldDisplayDialogue(d, variables, inventory, triggeredHotspots, completedDialogueIds, {
          isRevisit,
          repeatIntroOnRevisit: repeatIntro,
        }) &&
        d.backgroundOverride
      ) {
        bg = d.backgroundOverride;
      }
    }
    return bg;
  }, [currentScene, dialogueIndex, variables, inventory, triggeredHotspots, completedDialogueIds, visitedSceneIds]);

  const effectiveBgmTheme = useMemo(() => {
    if (!currentScene) return project.titleScreen?.bgmTheme || 'theme_mystery';
    let bgm = currentScene.bgmTheme || project.titleScreen?.bgmTheme || 'theme_mystery';
    const isRevisit = visitedSceneIds.includes(currentScene.id);
    const repeatIntro = currentScene.pacStates?.repeatIntroOnRevisit === true;
    for (let i = 0; i <= dialogueIndex && i < (currentScene.dialogues || []).length; i++) {
      const d = currentScene.dialogues[i];
      if (
        d &&
        shouldDisplayDialogue(d, variables, inventory, triggeredHotspots, completedDialogueIds, {
          isRevisit,
          repeatIntroOnRevisit: repeatIntro,
        }) &&
        d.bgmOverride
      ) {
        bgm = d.bgmOverride;
      }
    }
    return bgm;
  }, [currentScene, dialogueIndex, variables, inventory, triggeredHotspots, completedDialogueIds, visitedSceneIds, project.titleScreen]);

  // Are we at the end of displayable dialogues in current scene?
  const isEndOfDialogues = useMemo(() => {
    if (!currentScene) return true;
    return (
      findNextDisplayableDialogueIndex(
        currentScene,
        dialogueIndex + 1,
        variables,
        inventory,
        triggeredHotspots,
        completedDialogueIds,
        visitedSceneIds
      ) === -1
    );
  }, [currentScene, dialogueIndex, variables, inventory, triggeredHotspots, completedDialogueIds, visitedSceneIds]);

  // Show choices only after the last visible dialogue has finished typing (or immediately on skip / missing dialogue)
  const canShowChoices = isEndOfDialogues && (!isTyping || !currentDialogue);

  // Variables permitted in player-facing UI (excludes internal visibleToPlayer: false vars)
  const visibleVariables = useMemo(
    () => (project.variables || []).filter(isVariableVisibleToPlayer),
    [project.variables]
  );

  // Live evaluated choices state (hides locked choices by default unless showWhenLocked === true)
  const sceneChoicesState = useMemo(
    () =>
      evaluateSceneChoices(
        currentScene?.choices,
        variables,
        inventory,
        project.items,
        triggeredHotspots
      ),
    [currentScene?.choices, variables, inventory, project.items, triggeredHotspots]
  );

  // PAC scene narrative status (intro, pending, confrontation, completed, no forced generic phrase)
  const pacStatus = useMemo(
    () =>
      resolvePacSceneStatus(
        currentScene,
        variables,
        inventory,
        triggeredHotspots,
        visitedSceneIds,
        project.items
      ),
    [currentScene, variables, inventory, triggeredHotspots, visitedSceneIds, project.items]
  );

  // If Debug HUD or state mutation makes the currently displayed conditional dialogue invalid, snap forward to next valid dialogue
  useEffect(() => {
    if (viewMode !== 'PLAYING' || !currentScene || !currentDialogue) return;
    const isRevisit = visitedSceneIds.includes(currentScene.id);
    const repeatIntro = currentScene.pacStates?.repeatIntroOnRevisit === true;
    if (
      !shouldDisplayDialogue(
        currentDialogue,
        variables,
        inventory,
        triggeredHotspots,
        completedDialogueIds,
        { isRevisit, repeatIntroOnRevisit: repeatIntro }
      )
    ) {
      const nextValid = findNextDisplayableDialogueIndex(
        currentScene,
        dialogueIndex,
        variables,
        inventory,
        triggeredHotspots,
        completedDialogueIds,
        visitedSceneIds
      );
      setDialogueIndex(nextValid !== -1 ? nextValid : currentScene.dialogues.length);
    }
  }, [viewMode, currentScene, currentDialogue, dialogueIndex, variables, inventory, triggeredHotspots, completedDialogueIds, visitedSceneIds]);

  // Initialize variables map
  const initVariables = () => buildInitialVariables(project);

  // Push rollback snapshot (up to 40 steps)
  const pushRollbackSnapshot = () => {
    const snap: RollbackSnapshot = {
      sceneId: currentSceneId,
      dialogueIndex,
      variables: { ...variables },
      inventory: [...inventory],
      triggeredHotspots: [...triggeredHotspots],
      completedDialogueIds: [...completedDialogueIds],
      visitedSceneIds: [...visitedSceneIds],
      activeFx: activeFx ? { ...activeFx, layerOverrides: { ...(activeFx.layerOverrides || {}) } } : undefined,
      history: [...history],
    };
    setRollbackStack((prev) => [...prev.slice(-39), snap]);
  };

  // Rollback one step (Ren'Py style Undo)
  const handleRollback = () => {
    if (rollbackStack.length === 0) return;
    const prev = rollbackStack[rollbackStack.length - 1];
    if (typewriterTimerRef.current) clearInterval(typewriterTimerRef.current);
    skipDialogueEffectsRef.current = true;
    setRollbackStack((s) => s.slice(0, -1));
    setIsAutoPlay(false);
    setActiveObservation(null);
    setPacDialogueDismissed(false);
    setVariables(prev.variables);
    setInventory(prev.inventory);
    setTriggeredHotspots(prev.triggeredHotspots);
    setCompletedDialogueIds(prev.completedDialogueIds);
    setVisitedSceneIds(prev.visitedSceneIds);
    setActiveFx(prev.activeFx);
    setHistory(prev.history);
    setCurrentSceneId(prev.sceneId);
    setDialogueIndex(prev.dialogueIndex);
    audioEngine.playSfx('click');
  };

  // Start new game
  const handleStartNewGame = () => {
    audioEngine.playSfx('choice');
    const freshVars = initVariables();
    playTimeSecondsRef.current = 0;
    setVariables(freshVars);
    setInventory([]);
    setTriggeredHotspots([]);
    setCompletedDialogueIds([]);
    setVisitedSceneIds([]);
    setActiveFx(undefined);
    setRollbackStack([]);
    setActiveObservation(null);
    setPacDialogueDismissed(false);
    setIsUiHidden(false);
    setConfirmSaveAction(null);
    const firstSceneId = project.initialSceneId || project.scenes[0]?.id || '';
    const firstScene = project.scenes.find((s) => s.id === firstSceneId) || project.scenes[0];
    const startDialIdx = findNextDisplayableDialogueIndex(firstScene, 0, freshVars, [], [], [], []);
    setCurrentSceneId(firstSceneId);
    setDialogueIndex(startDialIdx >= 0 ? startDialIdx : 0);
    setHistory([]);
    setActiveEnding(null);
    setViewMode('PLAYING');
  };

  // Use Item from Inventory Footer (confirms runtime application before mutating state or showing success)
  const handleUseItem = (item: VNInventoryItem): { used: boolean; message: string } => {
    const result = applyUseItem(item, variables, inventory, project.variables);
    if (!result.used) {
      audioEngine.playSfx('warning');
      setFloatingNotification(result.message);
      setTimeout(() => setFloatingNotification(null), 3500);
      return { used: false, message: result.message };
    }
    audioEngine.playSfx('choice');
    setVariables(result.variables);
    setInventory(result.inventory);
    setFloatingNotification(result.message);
    setTimeout(() => setFloatingNotification(null), 3500);
    triggerAutosave({
      variables: result.variables,
      inventory: result.inventory,
    });
    return { used: true, message: result.message };
  };

  // Combine / Fuse Items (Drag and Drop in Inventory)
  const handleCombineItems = (itemAId: string, itemBId: string) => {
    const result = applyCombineItems(
      project.itemRecipes,
      project.items,
      itemAId,
      itemBId,
      inventory
    );
    if (result.fused) {
      const sfx = (result.recipe?.sfx as any) || 'sparkle';
      audioEngine.playSfx(sfx);
      setInventory(result.inventory);
      setFloatingNotification(result.message);
      setTimeout(() => setFloatingNotification(null), 4500);
      triggerAutosave({
        inventory: result.inventory,
      });
    } else {
      audioEngine.playSfx('warning');
      setFloatingNotification(result.message);
      setTimeout(() => setFloatingNotification(null), 3000);
    }
  };

  // Point and Click (PAC) Hotspot Interaction Handler
  const handleTriggerHotspot = (hotspot: VNHotspot) => {
    const result = applyHotspotEffects(
      hotspot,
      variables,
      inventory,
      triggeredHotspots,
      project.variables,
      project.items
    );

    if (result.blocked) {
      audioEngine.playSfx('warning');
      setFloatingNotification(result.reason || 'Trancado!');
      setTimeout(() => setFloatingNotification(null), 3500);
      return;
    }

    // Play sound effect
    const sfxName =
      (hotspot.sfx as any) ||
      (hotspot.actionType === 'change_scene'
        ? 'gate_creak'
        : hotspot.actionType === 'collect_item'
        ? 'chime'
        : 'click');
    audioEngine.playSfx(sfxName);

    // Apply synchronous state updates
    setInventory(result.inventory);
    setVariables(result.variables);
    setTriggeredHotspots(result.triggeredHotspots);

    let nextFxForSave = activeFx;
    if (hotspot.fxEffects) {
      const nextFx = resolveFxState(currentScene, activeFx, hotspot.fxEffects, Date.now());
      nextFxForSave = nextFx;
      setFxNowMs(Date.now());
      setActiveFx(nextFx);
    }

    if (result.collectedItemId) {
      const rewardItem = (project.items || []).find((i) => i.id === result.collectedItemId);
      setFloatingNotification(`✦ Item Encontrado: ${rewardItem?.name || result.collectedItemId}!`);
      setTimeout(() => setFloatingNotification(null), 4000);
    } else if (result.removedItems.length > 0 && difficulty !== 'hard') {
      const removedNames = result.removedItems
        .map((id) => (project.items || []).find((i) => i.id === id)?.name || id)
        .join(', ');
      setFloatingNotification(`Item consumido: ${removedNames}`);
      setTimeout(() => setFloatingNotification(null), 3200);
    } else if (result.visibleChanges.length > 0 && difficulty !== 'hard') {
      setFloatingNotification(result.visibleChanges.join('  ·  '));
      setTimeout(() => setFloatingNotification(null), 3500);
    }

    const nextTargetSceneId = result.resolvedTargetSceneId;

    // Observation dialogue speech or direct transition (using updated state & deterministic target)
    if (hotspot.customDialogueText) {
      const interpolated = interpolateVariables(
        hotspot.customDialogueText,
        result.variables,
        project.variables
      );
      const obsSnapshot = {
        title: hotspot.title,
        speaker: hotspot.speaker || currentDialogue?.speaker || 'Arthur',
        text: interpolated,
        targetSceneId: nextTargetSceneId,
      };
      setActiveObservation(obsSnapshot);

      const nextHistory = [
        ...history,
        {
          speaker: hotspot.speaker || hotspot.title,
          text: interpolated,
        },
      ];
      setHistory(nextHistory);
      triggerAutosave({
        variables: result.variables,
        inventory: result.inventory,
        triggeredHotspots: result.triggeredHotspots,
        activeFx: nextFxForSave,
        activeObservation: obsSnapshot,
        history: nextHistory,
      });
    } else if (nextTargetSceneId) {
      pushRollbackSnapshot();
      transitionToScene(nextTargetSceneId, result.variables, result.inventory, result.triggeredHotspots);
    } else {
      triggerAutosave({
        variables: result.variables,
        inventory: result.inventory,
        triggeredHotspots: result.triggeredHotspots,
        activeFx: nextFxForSave,
      });
    }
  };

  // Stop BGM when unmounting VNPlayer
  useEffect(() => {
    return () => {
      audioEngine.stopBgm();
    };
  }, []);

  // Scene & BGM audio controller (supports mid-scene bgmOverride)
  useEffect(() => {
    if (viewMode === 'TITLE') {
      const titleBgm = project.titleScreen?.bgmTheme || 'theme_mystery';
      audioEngine.playBgm(titleBgm);
    } else if (viewMode === 'PLAYING' && currentScene) {
      audioEngine.playBgm(effectiveBgmTheme);
    } else if (viewMode === 'ENDING') {
      audioEngine.playBgm('theme_peaceful');
    }
  }, [viewMode, currentScene, effectiveBgmTheme, project.titleScreen]);

  const handleSafeExit = () => {
    audioEngine.stopBgm();
    onExit();
  };

  const handleSafeOpenEditor = () => {
    audioEngine.stopBgm();
    if (onOpenEditor) onOpenEditor();
  };

  // Resolved dialogue text with live {variable} interpolation
  const resolvedDialogueText = useMemo(() => {
    if (!currentDialogue) return '';
    return interpolateVariables(currentDialogue.text || '', variables, project.variables);
  }, [currentDialogue, variables, project.variables]);

  // Typewriter effect & dialogue-level side effects when dialogue changes
  useEffect(() => {
    if (viewMode !== 'PLAYING' || !currentDialogue) return;

    if (typewriterTimerRef.current) {
      clearInterval(typewriterTimerRef.current);
    }

    const suppressEffects = skipDialogueEffectsRef.current;
    skipDialogueEffectsRef.current = false;

    // Play SFX on dialogue line
    if (!suppressEffects && currentDialogue.sfx && currentDialogue.sfx !== 'none') {
      audioEngine.playSfx(currentDialogue.sfx);
    }

    // Apply dialogue-level variableEffects if configured
    let updatedVarsForText = variables;
    if (!suppressEffects && currentDialogue.variableEffects) {
      const entries = Object.entries(currentDialogue.variableEffects);
      if (entries.length > 0) {
        const eff = applyVariableEffects(
          variables,
          currentDialogue.variableEffects,
          project.variables
        );
        updatedVarsForText = eff.variables;
        setVariables(eff.variables);
        if (eff.visibleChanges.length > 0 && difficulty !== 'hard') {
          setFloatingNotification(eff.visibleChanges.join('  ·  '));
          setTimeout(() => setFloatingNotification(null), 3200);
        }
      }
    }

    // Apply dialogue-level dynamic FX directive (or revert dialogue-scoped FX)
    if (!suppressEffects) {
      if (currentDialogue.fxEffects) {
        const now = Date.now();
        setFxNowMs(now);
        setActiveFx((prev) => resolveFxState(currentScene, prev, currentDialogue.fxEffects, now));
      } else if (activeFx?.persistence === 'dialogue') {
        setActiveFx(undefined);
      }
    }

    // Consume dialogue-level itemRemovals if configured
    if (!suppressEffects && currentDialogue.itemRemovals && currentDialogue.itemRemovals.length > 0) {
      const removeSet = new Set(currentDialogue.itemRemovals);
      setInventory((prev) => prev.filter((id) => !removeSet.has(id)));
    }

    // Grant item reward on dialogue line if configured
    if (
      !suppressEffects &&
      currentDialogue.itemRewardId &&
      !inventory.includes(currentDialogue.itemRewardId)
    ) {
      const rewardItem = (project.items || []).find((i) => i.id === currentDialogue.itemRewardId);
      if (rewardItem) {
        setInventory((prev) => (prev.includes(rewardItem.id) ? prev : [...prev, rewardItem.id]));
        audioEngine.playSfx('chime');
        setFloatingNotification(`✦ Item Coletado: ${rewardItem.name}`);
        setTimeout(() => setFloatingNotification(null), 3500);
      }
    }

    // Track completed one-shot / intro dialogue IDs so revisits don't repeat them
    if (!suppressEffects && (currentDialogue.once || currentDialogue.role === 'intro')) {
      setCompletedDialogueIds((prev) =>
        prev.includes(currentDialogue.id) ? prev : [...prev, currentDialogue.id]
      );
    }

    const fullText = interpolateVariables(
      currentDialogue.text || '',
      updatedVarsForText,
      project.variables
    );
    const codePoints = Array.from(fullText);
    if (isFastForward || codePoints.length === 0) {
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
      setDisplayedText(codePoints.slice(0, charIdx).join(''));

      // Optional subtle typewriter tick
      if (charIdx % 3 === 0) {
        audioEngine.playSfx('typewriter');
      }

      if (charIdx >= codePoints.length) {
        if (typewriterTimerRef.current) clearInterval(typewriterTimerRef.current);
        setIsTyping(false);
      }
    }, speed);

    return () => {
      if (typewriterTimerRef.current) clearInterval(typewriterTimerRef.current);
    };
  }, [currentDialogue, viewMode, isFastForward, settings.textSpeed]);

  // Auto-play timer (pauses cleanly when UI is hidden to preserve visual appreciation)
  useEffect(() => {
    if (!isAutoPlay || isTyping || isUiHidden || viewMode !== 'PLAYING') return;

    // If at end of scene with choices, stop autoplay
    if (isEndOfDialogues && currentScene?.choices && currentScene.choices.length > 0) {
      setIsAutoPlay(false);
      return;
    }

    const timer = setTimeout(() => {
      handleAdvanceDialogue();
    }, settings.autoSpeed);

    return () => clearTimeout(timer);
  }, [isAutoPlay, isTyping, isUiHidden, viewMode, isEndOfDialogues, settings.autoSpeed]);

  // Advance dialogue or transition scene
  const handleAdvanceDialogue = () => {
    if (isTyping && currentDialogue) {
      // Instant reveal — guard newly revealed choices against accidental click-through
      if (typewriterTimerRef.current) clearInterval(typewriterTimerRef.current);
      if (isEndOfDialogues && currentScene?.choices && currentScene.choices.length > 0 && !currentScene.isEnding) {
        choicesGuardUntilRef.current = Date.now() + 260;
      }
      setDisplayedText(resolvedDialogueText);
      setIsTyping(false);
      return;
    }

    if (!currentScene) return;

    pushRollbackSnapshot();

    // Record into history (interpolated)
    if (currentDialogue) {
      setHistory((prev) => [
        ...prev,
        { speaker: currentDialogue.speaker, text: resolvedDialogueText },
      ]);
    }

    const nextDisplayIdx = findNextDisplayableDialogueIndex(
      currentScene,
      dialogueIndex + 1,
      variables,
      inventory,
      triggeredHotspots,
      completedDialogueIds,
      visitedSceneIds
    );
    if (nextDisplayIdx !== -1) {
      setDialogueIndex(nextDisplayIdx);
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

  // Get CSS animation class for scene transition
  const getTransitionAnimClass = (transition?: VNSceneTransition) => {
    switch (transition) {
      case 'fade':
        return 'animate-vn-fade';
      case 'dissolve':
        return 'animate-vn-dissolve';
      case 'slide-left':
        return 'animate-vn-slide-left';
      case 'slide-right':
        return 'animate-vn-slide-right';
      case 'zoom':
        return 'animate-vn-zoom';
      default:
        return '';
    }
  };

  // Transition to target scene (marks previous scene visited & honors FX persistence)
  const transitionToScene = (
    targetSceneId: string,
    overrideVars?: Record<string, number>,
    overrideInv?: string[],
    overrideTriggered?: string[],
    overrideFx?: VNActiveFxState | null
  ) => {
    const nextScene = project.scenes.find((s) => s.id === targetSceneId);
    if (!nextScene) {
      console.warn(`Cena "${targetSceneId}" não encontrada. Retornando ao início.`);
      setCurrentSceneId(project.initialSceneId);
      setDialogueIndex(0);
      return;
    }

    const nextVisited = visitedSceneIds.includes(currentSceneId)
      ? visitedSceneIds
      : [...visitedSceneIds, currentSceneId];
    setVisitedSceneIds(nextVisited);

    const nextVars = overrideVars || variables;
    const nextInv = overrideInv || inventory;
    const nextTriggered = overrideTriggered || triggeredHotspots;
    const firstValidIdx = findNextDisplayableDialogueIndex(
      nextScene,
      0,
      nextVars,
      nextInv,
      nextTriggered,
      completedDialogueIds,
      nextVisited
    );

    const nextActiveFx =
      overrideFx !== undefined
        ? (overrideFx && overrideFx.persistence === 'global' ? overrideFx : undefined)
        : (activeFx?.persistence === 'global' ? activeFx : undefined);
    setActiveFx(nextActiveFx);

    const nextDialIdx = firstValidIdx >= 0 ? firstValidIdx : nextScene.dialogues.length;

    audioEngine.playSfx('page_turn');
    setSceneTransitionAnim(getTransitionAnimClass(nextScene.transition || 'fade'));
    setSceneRenderKey((k) => k + 1);
    setCurrentSceneId(targetSceneId);
    setDialogueIndex(nextDialIdx);

    triggerAutosave({
      sceneId: targetSceneId,
      sceneTitle: nextScene.title,
      dialogueIndex: nextDialIdx,
      variables: nextVars,
      inventory: nextInv,
      triggeredHotspots: nextTriggered,
      visitedSceneIds: nextVisited,
      activeFx: nextActiveFx,
      activeObservation: null,
      pacDialogueDismissed: false,
      thumbnail: sanitizeSaveThumbnail(nextScene.background),
    });
  };

  // Choice Selection
  const handleSelectChoice = (choice: VNChoice) => {
    if (Date.now() < choicesGuardUntilRef.current) {
      return;
    }
    const lockResult = evaluateChoiceLock(
      choice,
      variables,
      inventory,
      project.items,
      triggeredHotspots
    );
    if (lockResult.isLocked) {
      audioEngine.playSfx('warning');
      return;
    }

    pushRollbackSnapshot();
    audioEngine.playSfx('choice');

    const result = applyChoiceEffects(choice, variables, inventory, project.variables);
    setVariables(result.variables);
    setInventory(result.inventory);

    let nextFxState: VNActiveFxState | undefined = activeFx;
    if (choice.fxEffects) {
      const now = Date.now();
      setFxNowMs(now);
      nextFxState = resolveFxState(currentScene, activeFx, choice.fxEffects, now);
    }

    if (result.addedItems.length > 0) {
      const names = result.addedItems
        .map((id) => (project.items || []).find((i) => i.id === id)?.name || id)
        .join(', ');
      setFloatingNotification(`✦ Item Obtido: ${names}`);
      setTimeout(() => setFloatingNotification(null), 3500);
      audioEngine.playSfx('chime');
    } else if (result.removedItems.length > 0 && difficulty !== 'hard') {
      const removedNames = result.removedItems
        .map((id) => (project.items || []).find((i) => i.id === id)?.name || id)
        .join(', ');
      setFloatingNotification(`Item consumido: ${removedNames}`);
      setTimeout(() => setFloatingNotification(null), 3200);
    } else if (result.visibleChanges.length > 0 && difficulty !== 'hard') {
      setFloatingNotification(result.visibleChanges.join('  ·  '));
      setTimeout(() => setFloatingNotification(null), 3200);
    }

    transitionToScene(
      choice.targetSceneId,
      result.variables,
      result.inventory,
      triggeredHotspots,
      choice.fxEffects ? (nextFxState || null) : undefined
    );
  };

  // Evaluate lock status using shared multi-condition evaluator
  const getChoiceLock = (choice: VNChoice) =>
    evaluateChoiceLock(choice, variables, inventory, project.items, triggeredHotspots);

  // Trigger Ending sequence (aligned with shared 6-operator resolution)
  const triggerEnding = (endingId?: string) => {
    audioEngine.playSfx('chime');
    const targetEnding = resolveEndingForScene(project, endingId, variables);

    if (targetEnding) {
      const res = recordUnlockedEnding(project.id, targetEnding.id);
      setUnlockedEndings(getUnlockedEndings(project.id));
      setActiveEnding(targetEnding);
      if (!res.ok && res.error) {
        setFloatingNotification(res.error);
        setTimeout(() => setFloatingNotification(null), 4000);
      }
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

  // Build a complete, isolated save snapshot preserving all gameplay state
  const buildSaveSnapshot = (
    slotNumber: number,
    overrides?: Partial<VNSaveState>
  ): VNSaveState => {
    const targetSceneId = overrides?.sceneId ?? currentSceneId;
    const targetScene = project.scenes.find((s) => s.id === targetSceneId) || currentScene;
    const rawFx = overrides && 'activeFx' in overrides ? overrides.activeFx : activeFx;
    const clonedFx = rawFx
      ? {
          ...rawFx,
          layerOverrides: rawFx.layerOverrides ? { ...rawFx.layerOverrides } : undefined,
        }
      : undefined;
    const rawObs =
      overrides && 'activeObservation' in overrides
        ? overrides.activeObservation
        : activeObservation;

    return {
      id: `save_${slotNumber}_${Date.now()}`,
      slotNumber,
      saveType: slotNumber === AUTOSAVE_SLOT_NUMBER ? 'auto' : 'manual',
      schemaVersion: CURRENT_SCHEMA_VERSION,
      projectId: project.id,
      projectTitle: project.title,
      timestamp: Date.now(),
      sceneId: targetSceneId,
      sceneTitle: overrides?.sceneTitle ?? (targetScene?.title || targetSceneId),
      dialogueIndex: overrides?.dialogueIndex ?? dialogueIndex,
      variables: { ...(overrides?.variables ?? variables) },
      inventory: [...(overrides?.inventory ?? inventory)],
      triggeredHotspots: [...(overrides?.triggeredHotspots ?? triggeredHotspots)],
      completedDialogueIds: [...(overrides?.completedDialogueIds ?? completedDialogueIds)],
      visitedSceneIds: [...(overrides?.visitedSceneIds ?? visitedSceneIds)],
      activeFx: clonedFx,
      activeObservation: rawObs ? { ...rawObs } : null,
      pacDialogueDismissed: overrides?.pacDialogueDismissed ?? pacDialogueDismissed,
      difficulty: overrides?.difficulty ?? difficulty,
      history: (overrides?.history ?? history).map((h) => ({ ...h })),
      playTimeSeconds: overrides?.playTimeSeconds ?? playTimeSecondsRef.current,
      thumbnail:
        overrides?.thumbnail !== undefined
          ? sanitizeSaveThumbnail(overrides.thumbnail)
          : sanitizeSaveThumbnail(targetScene?.background),
    };
  };

  // Independent autosave trigger (configurable by author via settings.autosaveEnabled)
  const triggerAutosave = (overrides?: Partial<VNSaveState>) => {
    if (!autosaveEnabled) return;
    const snap = buildSaveSnapshot(AUTOSAVE_SLOT_NUMBER, overrides);
    const res = saveAutosave(snap);
    setSavesRevision((r) => r + 1);
    if (!res.ok && res.error) {
      setFloatingNotification(res.error);
      setTimeout(() => setFloatingNotification(null), 4000);
    }
  };

  const openSavesModal = (mode: 'save' | 'load', returnTo: 'TITLE' | 'PLAYING') => {
    setSavesModalMode(mode);
    setSavesReturnViewMode(returnTo);
    setConfirmSaveAction(null);
    setIsAutoPlay(false);
    setIsFastForward(false);
    setViewMode('SAVES_MODAL');
  };

  const executeManualSave = (slotNumber: number) => {
    audioEngine.playSfx('click');
    const saveState = buildSaveSnapshot(slotNumber);
    const res = saveGameSlot(saveState);
    setConfirmSaveAction(null);
    setSavesRevision((r) => r + 1);
    const label = String(slotNumber).padStart(2, '0');
    setFloatingNotification(
      res.ok ? `Progresso salvo no Slot ${label}` : res.error || `Falha ao salvar no Slot ${label}`
    );
    setTimeout(() => setFloatingNotification(null), res.ok ? 2500 : 4000);
  };

  const executeDeleteSave = (slotNumber: number) => {
    audioEngine.playSfx('click');
    const res = deleteSaveSlot(project.id, slotNumber);
    setConfirmSaveAction(null);
    setSavesRevision((r) => r + 1);
    const label = slotNumber === AUTOSAVE_SLOT_NUMBER ? 'Autosave' : `Slot ${String(slotNumber).padStart(2, '0')}`;
    setFloatingNotification(
      res.ok ? `${label} excluído` : res.error || `Falha ao excluir ${label}`
    );
    setTimeout(() => setFloatingNotification(null), 2500);
  };

  const loadSaveState = (slot: VNSaveState) => {
    audioEngine.playSfx('choice');
    if (typewriterTimerRef.current) clearInterval(typewriterTimerRef.current);
    skipDialogueEffectsRef.current = true;
    playTimeSecondsRef.current = Math.max(0, Math.floor(slot.playTimeSeconds || 0));
    setCurrentSceneId(slot.sceneId);
    setDialogueIndex(slot.dialogueIndex || 0);
    setVariables({ ...(slot.variables || {}) });
    setInventory([...(slot.inventory || [])]);
    setTriggeredHotspots([...(slot.triggeredHotspots || [])]);
    setCompletedDialogueIds([...(slot.completedDialogueIds || [])]);
    setVisitedSceneIds([...(slot.visitedSceneIds || [])]);
    setActiveFx(
      slot.activeFx
        ? {
            ...slot.activeFx,
            layerOverrides: slot.activeFx.layerOverrides ? { ...slot.activeFx.layerOverrides } : undefined,
          }
        : undefined
    );
    setActiveObservation(slot.activeObservation ? { ...slot.activeObservation } : null);
    setPacDialogueDismissed(Boolean(slot.pacDialogueDismissed));
    if (slot.difficulty) {
      setDifficulty(slot.difficulty);
    }
    setRollbackStack([]);
    setActiveEnding(null);
    setIsUiHidden(false);
    setIsAutoPlay(false);
    setIsFastForward(false);
    setConfirmSaveAction(null);
    setHistory((slot.history || []).map((h) => ({ ...h })));
    setViewMode('PLAYING');
    setFloatingNotification(`Carregado: ${slot.sceneTitle}`);
    setTimeout(() => setFloatingNotification(null), 2500);
  };

  // Resolve save thumbnail from save metadata or live project scene background
  const resolveSaveThumbnail = (save: VNSaveState): string | null => {
    if (save.thumbnail) {
      return getSceneBackground(save.thumbnail);
    }
    const sc = project.scenes.find((s) => s.id === save.sceneId);
    if (sc?.background && sc.backgroundType !== 'video') {
      return getSceneBackground(sc.background);
    }
    return null;
  };

  // Toggle Mute
  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    audioEngine.setMuted(next);
  };

  // Keyboard navigation shortcuts (safe during visual appreciation / hidden HUD)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (viewMode === 'SAVES_MODAL' && e.code === 'Escape') {
        e.preventDefault();
        setConfirmSaveAction(null);
        setViewMode(savesReturnViewMode);
        return;
      }
      if (viewMode !== 'PLAYING') return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

      if (e.code === 'KeyH') {
        e.preventDefault();
        setIsUiHidden((prev) => !prev);
        return;
      }
      if (e.code === 'Escape' && isUiHidden) {
        e.preventDefault();
        setIsUiHidden(false);
        return;
      }
      if (isUiHidden) {
        // Block advancing, rollback, or toggling overlays while admiring the art
        if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowLeft' || e.code === 'PageUp') {
          e.preventDefault();
        }
        return;
      }
      if (showBacklog || showAttributesSheet || showDebugHud) return;

      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        handleAdvanceDialogue();
      } else if (e.code === 'ArrowLeft' || e.code === 'PageUp') {
        e.preventDefault();
        handleRollback();
      } else if (e.code === 'KeyL') {
        setShowBacklog((prev) => !prev);
      } else if (e.code === 'KeyA') {
        setIsAutoPlay((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [viewMode, isTyping, isUiHidden, showBacklog, showAttributesSheet, showDebugHud, currentDialogue, currentScene, rollbackStack, savesReturnViewMode]);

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
      <div className="relative w-full h-[100dvh] overflow-hidden bg-slate-950 flex flex-col justify-between select-none">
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
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-4 sm:px-8 py-4 sm:py-6 shrink-0">
          <div className="flex items-center gap-2 sm:gap-3">
            <span className="font-serif-novel text-lg sm:text-xl tracking-wider text-amber-400 font-bold drop-shadow">
              VN STUDIO
            </span>
            <span className="hidden xs:inline text-xs text-slate-400">· Modo de Execução</span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
            <button
              onClick={toggleMute}
              className="p-2 sm:p-2.5 rounded-lg bg-slate-900/80 text-slate-200 hover:text-white hover:bg-slate-800 transition-colors border border-slate-700/60 shadow-sm"
              title={isMuted ? 'Ativar Som' : 'Silenciar'}
            >
              {isMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
            </button>
            {onOpenEditor && (
              <button
                onClick={handleSafeOpenEditor}
                className="px-3 sm:px-4 py-2 text-xs font-semibold text-slate-200 bg-slate-900/80 hover:bg-slate-800 border border-slate-700/60 rounded-lg transition-colors whitespace-nowrap"
              >
                Editar Jogo
              </button>
            )}
            <button
              onClick={handleSafeExit}
              className="px-3 sm:px-4 py-2 text-xs font-semibold text-slate-300 hover:text-white bg-slate-900/60 hover:bg-slate-800/80 rounded-lg border border-slate-700/40 transition-colors whitespace-nowrap"
            >
              Voltar ao Início
            </button>
          </div>
        </div>

        {/* Center Title & Action Menu */}
        <div className="relative z-10 flex-1 min-h-0 overflow-y-auto flex flex-col items-center justify-center px-4 sm:px-6 py-4 text-center max-w-4xl w-full mx-auto">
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
                onClick={() => openSavesModal('load', 'TITLE')}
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

        {/* Floating Toast Notification on Title/Modals */}
        {floatingNotification && (
          <div className="fixed top-6 left-1/2 -translate-x-1/2 z-[60] bg-slate-900/95 border border-amber-500/50 text-amber-300 px-5 py-2.5 rounded-full shadow-2xl text-xs font-semibold tracking-wide backdrop-blur-md flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400" />
            <span>{floatingNotification}</span>
          </div>
        )}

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
      <div className="relative w-full h-[100dvh] overflow-hidden bg-slate-950 flex flex-col justify-between select-none">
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

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-4 sm:px-8 py-4 sm:py-6 shrink-0">
          <span className="font-serif-novel text-base sm:text-lg text-amber-400 font-bold tracking-widest">
            VN STUDIO · DESFECHO
          </span>
          <button
            onClick={() => setViewMode('TITLE')}
            className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-white bg-slate-900/80 rounded-lg border border-slate-700 transition-colors"
          >
            Menu Principal
          </button>
        </div>

        <div className="relative z-10 flex-1 min-h-0 overflow-y-auto max-w-2xl w-full mx-auto px-4 sm:px-6 py-4 text-center flex flex-col items-center justify-center">
          <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold border mb-4 ${badge.color}`}>
            <Award className="w-3.5 h-3.5" />
            <span>{badge.label}</span>
          </div>

          <h2 className="text-2xl sm:text-4xl font-serif-novel font-bold text-white mb-4 drop-shadow-md">
            {activeEnding.title}
          </h2>

          <p className="text-sm sm:text-base text-slate-300 leading-relaxed mb-6 sm:mb-8 max-w-xl mx-auto">
            {activeEnding.description}
          </p>

          {/* End-Game Attributes Summary (Strictly visibleToPlayer only) */}
          {visibleVariables.length > 0 && (
            <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 mb-6 sm:mb-8 backdrop-blur-sm w-full max-w-md mx-auto">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3 text-left">
                Pontuação Final dos Atributos
              </h4>
              <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
                {visibleVariables.map((v) => {
                  const val = variables[v.key] ?? v.initialValue;
                  return (
                    <div key={v.id} className="flex items-center justify-between text-xs gap-2">
                      <span className="text-slate-300 font-medium truncate">{v.name}</span>
                      <span className="font-mono text-amber-400 font-bold shrink-0">{val}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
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

        <div className="relative z-10 px-6 py-4 text-center text-xs text-slate-500 shrink-0">
          Desfecho registrado com sucesso na Galeria de Conquistas.
        </div>
      </div>
    );
  }

  // Active Play View (Gameplay)
  const sceneBg = getSceneBackground(effectiveBackgroundKey);
  const allChoicesLocked = sceneChoicesState.allLocked;

  // Dialogue Box style classes driven by TitleScreen.uiStyle preset
  const dialogueBoxStyleClasses =
    uiStyle === 'classic'
      ? 'bg-stone-950/95 border-2 border-amber-500/75 rounded-lg font-serif-novel shadow-[0_12px_36px_rgba(0,0,0,0.85)]'
      : uiStyle === 'cyber'
      ? 'bg-slate-950/92 border border-cyan-400/60 rounded-sm shadow-[0_0_28px_rgba(34,211,238,0.22)]'
      : uiStyle === 'minimal'
      ? 'bg-gradient-to-t from-black/95 via-black/75 to-black/30 border-t border-white/20 rounded-none shadow-2xl'
      : 'bg-slate-900/92 hover:bg-slate-900 border border-slate-700/80 hover:border-slate-600 rounded-2xl shadow-2xl backdrop-blur-md';

  const speakerBadgeClasses =
    uiStyle === 'cyber'
      ? 'bg-cyan-400 text-slate-950 rounded-sm'
      : uiStyle === 'classic'
      ? 'bg-amber-600 text-white rounded border border-amber-300/60'
      : uiStyle === 'minimal'
      ? 'bg-white text-slate-950 rounded-sm'
      : 'bg-amber-500 text-slate-950 rounded-full';

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden bg-slate-950 flex items-center justify-center select-none">
      {/* Responsive Stage Container (Fluid or 16:9 Cinema Mode) */}
      <div
        key={`stage-${sceneRenderKey}`}
        className={`relative w-full h-full overflow-hidden flex flex-col justify-between transition-all duration-500 ${sceneTransitionAnim} ${
          stageAspectMode === 'cinema'
            ? 'max-w-6xl max-h-[92dvh] aspect-[16/9] rounded-2xl border border-slate-800 shadow-[0_0_60px_rgba(0,0,0,0.9)] my-auto'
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

        {/* Layer 1: Dynamic Weather & Atmospheric Effects with Alpha Channels */}
        <WeatherLayer effect={effectiveFx.weatherEffect} />

        {/* Layer 2: Custom Alpha Layers (with dynamic show/hide/opacity overrides) */}
        <StageLayerRenderer layers={effectiveFx.layers} />

        {/* Layer 2.5: Dynamic Lighting Overlay */}
        {lightingOverlay && (
          <div
            className="absolute inset-0 pointer-events-none z-[14] transition-all duration-500"
            style={{
              background: lightingOverlay.background,
              opacity: lightingOverlay.opacity,
              mixBlendMode: lightingOverlay.mixBlendMode as React.CSSProperties['mixBlendMode'],
            }}
          />
        )}

        {/* Layer 3: Multiple Characters on Stage (kept visible in visual appreciation / hidden UI mode) */}
        <StageCharacters
          charactersOnStage={currentScene?.charactersOnStage}
          currentDialogue={currentDialogue}
          cameraEffect={currentDialogue?.cameraEffect}
        />

        {/* Layer 4: Interactive Point & Click Hotspots (PAC Mode) */}
        {isPacMode && !isUiHidden && (
          <div className="absolute inset-0 z-20 pointer-events-auto">
            {(currentScene?.hotspots || []).map((hotspot) => {
              const hsState = evaluateHotspotState(
                hotspot,
                variables,
                inventory,
                triggeredHotspots,
                project.items
              );
              if (!hsState.visible) {
                return null;
              }

              const radiusPx = hotspot.radius || 36;
              const isLocked = hsState.isLocked;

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
                  className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full group flex items-center justify-center select-none ${
                    isLocked ? 'cursor-not-allowed' : 'cursor-pointer'
                  }`}
                  title={
                    difficulty === 'hard'
                      ? undefined
                      : isLocked
                      ? `${hotspot.title} (${hsState.reason || 'Bloqueado'})`
                      : hotspot.title
                  }
                >
                  {/* Glowing Circle appearing smoothly on hover (suppressed in Hard Mode) */}
                  {difficulty !== 'hard' && (
                    <div
                      className={`absolute inset-0 rounded-full border-2 transition-all duration-300 ease-out pointer-events-none flex items-center justify-center ${
                        isLocked
                          ? 'border-slate-400/70 bg-slate-900/45 opacity-75 group-hover:opacity-100'
                          : 'border-amber-300 bg-amber-400/25 shadow-[0_0_28px_rgba(251,191,36,0.95),inset_0_0_12px_rgba(251,191,36,0.6)] opacity-0 scale-75 group-hover:opacity-100 group-hover:scale-100'
                      }`}
                    >
                      {isLocked ? (
                        <Lock className="w-4 h-4 text-slate-300" />
                      ) : (
                        <div className="w-2.5 h-2.5 rounded-full bg-amber-300 shadow-[0_0_8px_rgba(251,191,36,1)] animate-ping" />
                      )}

                      {/* Hover Title Tooltip */}
                      <div className={`absolute -top-9 left-1/2 -translate-x-1/2 bg-slate-950/95 px-2.5 py-1 rounded-md text-[11px] font-semibold tracking-wide whitespace-nowrap shadow-2xl flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none z-30 border ${
                        isLocked
                          ? 'border-rose-500/60 text-rose-200'
                          : 'border-amber-400/80 text-amber-300'
                      }`}>
                        {isLocked ? (
                          <Lock className="w-3 h-3 text-rose-400 shrink-0" />
                        ) : (
                          <Sparkles className="w-3 h-3 text-amber-400 shrink-0" />
                        )}
                        <span>{isLocked ? `${hotspot.title}: ${hsState.reason || 'Bloqueado'}` : hotspot.title}</span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Floating Variable Change Notification */}
        {!isUiHidden && floatingNotification && (
          <div className="absolute top-20 left-1/2 -translate-x-1/2 z-50 animate-bounce bg-slate-900/95 border border-amber-500/50 text-amber-300 px-5 py-2.5 rounded-full shadow-2xl text-xs font-semibold tracking-wide backdrop-blur-md flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400" />
            <span>{floatingNotification}</span>
          </div>
        )}

        {/* Floating PAC Observation / Inspection Speech Modal */}
        {!isUiHidden && activeObservation && (
          <div className="absolute bottom-20 left-1/2 -translate-x-1/2 z-35 w-full max-w-xl px-3 sm:px-4 animate-fadeIn">
            <div className="bg-slate-900/95 border-2 border-amber-500/80 rounded-2xl p-4 sm:p-5 shadow-[0_0_40px_rgba(0,0,0,0.9)] backdrop-blur-md relative max-h-[58dvh] overflow-y-auto">
              <div className="inline-flex bg-amber-500 text-slate-950 font-bold px-3 py-0.5 rounded-full text-xs uppercase tracking-wider shadow-md items-center gap-1.5 mb-2">
                <Sparkles className="w-3 h-3" />
                <span>{activeObservation.speaker || activeObservation.title}</span>
              </div>

              <div className="space-y-3">
                <p className="text-sm sm:text-base text-slate-100 leading-relaxed font-normal">
                  {activeObservation.text}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800 text-xs">
                  <span className="text-[11px] text-slate-400">
                    Ponto Inspecionado: <strong className="text-amber-300">{activeObservation.title}</strong>
                  </span>

                  <div className="flex items-center gap-2 ml-auto">
                    {activeObservation.targetSceneId ? (
                      <button
                        onClick={() => {
                          const target = activeObservation.targetSceneId!;
                          pushRollbackSnapshot();
                          setActiveObservation(null);
                          transitionToScene(target, variables, inventory);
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
          <div className="relative z-30 shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 sm:px-6 py-2.5 sm:py-3.5 bg-gradient-to-b from-slate-950/95 via-slate-950/70 to-transparent">
            {/* Scene Title & Navigation */}
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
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
                  {effectiveFx.weatherEffect && effectiveFx.weatherEffect !== 'none' && (
                    <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-sky-300 bg-sky-950/60 border border-sky-800/40 px-1.5 py-0.2 rounded font-mono capitalize">
                      <CloudRain className="w-3 h-3 text-sky-400" />
                      <span>{effectiveFx.weatherEffect}</span>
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
            <div className="flex flex-wrap items-center justify-end gap-1 sm:gap-1.5 ml-auto">
              {isEditorPlaytest && onOpenEditor && (
                <button
                  onClick={handleSafeOpenEditor}
                  className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-amber-400 hover:bg-amber-300 text-slate-950 transition-colors shadow flex items-center gap-1"
                  title="Retornar para o Editor de Cenas"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Voltar ao Editor</span>
                </button>
              )}

              {/* Developer Debug HUD Toggle */}
              <button
                onClick={() => setShowDebugHud((p) => !p)}
                className={`p-2 rounded-xl text-xs font-medium border transition-colors flex items-center gap-1 ${
                  showDebugHud
                    ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/60'
                    : 'bg-slate-900/80 text-slate-300 border-slate-700/60 hover:text-white'
                }`}
                title="Debug HUD (Variáveis, Itens, Salto de Cenas)"
              >
                <Bug className="w-4 h-4" />
                {isEditorPlaytest && <span className="hidden xl:inline">Debug</span>}
              </button>

              {/* Rollback (Ren'Py Style Undo) */}
              <button
                onClick={handleRollback}
                disabled={rollbackStack.length === 0}
                className={`p-2 rounded-xl text-xs font-medium border transition-colors flex items-center gap-1 ${
                  rollbackStack.length > 0
                    ? 'bg-slate-900/80 text-slate-200 border-slate-700/60 hover:text-white hover:border-amber-500/50'
                    : 'bg-slate-950/60 text-slate-600 border-slate-800/50 cursor-not-allowed'
                }`}
                title="Voltar Fala Anterior (Seta Esquerda / Scroll Cima)"
              >
                <Undo2 className="w-4 h-4" />
              </button>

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
                onClick={() => openSavesModal('save', 'PLAYING')}
                className="p-2 rounded-xl text-xs font-medium bg-slate-900/80 text-slate-300 border border-slate-700/60 hover:text-white transition-colors flex items-center gap-1"
                title="Salvar Jogo (Slots 01–06)"
              >
                <Save className="w-4 h-4" />
                <span className="hidden md:inline">Salvar</span>
              </button>

              <button
                onClick={() => openSavesModal('load', 'PLAYING')}
                className="p-2 rounded-xl text-xs font-medium bg-slate-900/80 text-slate-300 border border-slate-700/60 hover:text-white transition-colors flex items-center gap-1"
                title="Carregar Jogo Salvo"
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

        {/* Full-screen safe restore layer when HUD is hidden (prevents accidental advance/clicks) */}
        {isUiHidden && (
          <div
            onClick={(e) => {
              e.stopPropagation();
              setIsUiHidden(false);
            }}
            className="absolute inset-0 z-40 cursor-pointer flex items-end sm:items-start justify-center sm:justify-end p-4"
            aria-label="Restaurar interface"
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsUiHidden(false);
              }}
              className="min-h-[40px] px-4 py-2 rounded-full bg-slate-950/75 hover:bg-slate-900/95 text-white border border-slate-600/80 shadow-2xl backdrop-blur-md transition-all flex items-center gap-2 text-xs font-semibold"
              title="Restaurar Interface (H ou Esc)"
            >
              <Eye className="w-4 h-4 text-amber-400" />
              <span>Mostrar Interface</span>
            </button>
          </div>
        )}

      {/* NVL Full-Screen Literary Mode OR Standard ADV Bottom Area */}
      {!isUiHidden && isNvlMode && !(isPacMode && pacDialogueDismissed) ? (
        <div
          onClick={handleAdvanceDialogue}
          onWheel={(e) => {
            if (e.deltaY < -25 && rollbackStack.length > 0) handleRollback();
          }}
          className="relative z-30 flex-1 min-h-0 max-w-4xl w-full mx-auto px-3 sm:px-8 py-2 sm:py-4 flex flex-col justify-center overflow-hidden cursor-pointer"
        >
          <div className="bg-slate-950/88 border border-slate-700/70 rounded-2xl p-4 sm:p-8 backdrop-blur-md shadow-2xl max-h-full overflow-y-auto space-y-4 sm:space-y-5">
            {(currentScene?.dialogues || [])
              .slice(0, dialogueIndex + 1)
              .filter((d) =>
                shouldDisplayDialogue(
                  d,
                  variables,
                  inventory,
                  triggeredHotspots,
                  completedDialogueIds,
                  {
                    isRevisit: visitedSceneIds.includes(currentScene?.id || ''),
                    repeatIntroOnRevisit: currentScene?.pacStates?.repeatIntroOnRevisit === true,
                  }
                )
              )
              .map((d, idx, arr) => {
                const isLast = idx === arr.length - 1;
                const textContent = isLast
                  ? displayedText
                  : interpolateVariables(d.text || '', variables, project.variables);
                return (
                  <div
                    key={d.id}
                    className={`transition-opacity ${
                      isLast ? 'opacity-100' : 'opacity-65'
                    }`}
                  >
                    {d.speaker && d.speaker.toLowerCase() !== 'narrador' && (
                      <span className="text-xs font-bold uppercase tracking-wider text-amber-400 mr-2">
                        {d.speaker}:
                      </span>
                    )}
                    <p className="text-sm sm:text-lg text-slate-100 leading-relaxed inline whitespace-pre-wrap">
                      {textContent}
                      {isLast && isTyping && (
                        <span className="inline-block w-1.5 h-4 ml-1 bg-amber-400 animate-pulse" />
                      )}
                    </p>
                  </div>
                );
              })}

            {/* Inline Choices in NVL Mode */}
            {canShowChoices && currentScene?.choices && currentScene.choices.length > 0 && !currentScene.isEnding && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="pt-4 border-t border-slate-800 space-y-2.5 animate-fadeIn"
              >
                {allChoicesLocked && (
                  <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/50 text-rose-200 text-xs flex flex-wrap items-center justify-between gap-3">
                    <span className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                      <span>
                        Nenhuma escolha disponível neste estado (requisitos de variáveis ou itens não atingidos). Use/combine itens na mochila ou volte uma etapa.
                      </span>
                    </span>
                    {rollbackStack.length > 0 && (
                      <button
                        type="button"
                        onClick={handleRollback}
                        className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 font-semibold shrink-0"
                      >
                        Voltar etapa
                      </button>
                    )}
                  </div>
                )}
                {sceneChoicesState.visibleChoices.map(({ choice, lock }) => {
                  const isEnabled = !lock.isLocked;
                  return (
                    <button
                      key={choice.id}
                      onClick={() => handleSelectChoice(choice)}
                      disabled={!isEnabled}
                      className={`w-full p-3 sm:p-3.5 rounded-xl border text-left transition-all flex flex-wrap items-center justify-between gap-2 sm:gap-3 ${
                        isEnabled
                          ? 'bg-slate-900/90 hover:bg-slate-800 border-slate-700 hover:border-amber-400 text-slate-100 cursor-pointer'
                          : 'bg-slate-950/70 border-slate-800 text-slate-500 cursor-not-allowed opacity-70'
                      }`}
                    >
                      <span className="text-sm font-medium">
                        {interpolateVariables(choice.text, variables, project.variables)}
                      </span>
                      {lock.reason && (
                        <span className="text-[11px] text-rose-300 bg-rose-950/70 px-2 py-0.5 rounded flex items-center gap-1">
                          <Lock className="w-3 h-3 shrink-0" />
                          <span>{lock.reason}</span>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-800/70 text-[11px] text-slate-400">
              <span>Modo Literário (NVL) · Clique ou [Espaço] para avançar · [←] Voltar</span>
              <span className="font-mono">
                {Math.min(dialogueIndex + 1, currentScene?.dialogues.length || 1)}/{currentScene?.dialogues.length || 1}
              </span>
            </div>
          </div>
        </div>
      ) : (
        !isUiHidden && (
        <div className="relative z-30 flex-1 min-h-0 flex flex-col justify-end pointer-events-none">
          <div className="pointer-events-auto max-w-4xl w-full mx-auto px-3 sm:px-4 pb-2.5 sm:pb-4 pt-1 flex flex-col gap-2 sm:gap-2.5">
            {/* Direct Playtest Initial State Indicator */}
            {isEditorPlaytest && !playtestNoticeDismissed && (
              <div className="bg-cyan-950/90 border border-cyan-500/50 rounded-xl px-3 py-2 text-[11px] text-cyan-200 flex items-center justify-between gap-2 backdrop-blur-md shadow-lg">
                <span className="flex items-center gap-2 min-w-0">
                  <Bug className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span className="truncate sm:whitespace-normal">
                    <strong>Playtest direto:</strong> iniciado com variáveis iniciais e mochila vazia. Use o <em>Debug HUD</em> para simular estados avançados.
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setPlaytestNoticeDismissed(true)}
                  className="text-cyan-400 hover:text-white p-0.5 rounded shrink-0"
                  title="Ocultar aviso"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Choices Docked in Bottom Region (preserves characters & scenery above) */}
            {((canShowChoices || (isPacMode && (pacDialogueDismissed || !currentDialogue))) && currentScene?.choices && currentScene.choices.length > 0 && !currentScene.isEnding) && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex flex-col gap-2 animate-fadeIn"
              >
                <div className="text-center text-[11px] sm:text-xs font-semibold tracking-wider uppercase text-amber-400 drop-shadow">
                  {isPacMode ? 'Caminhos & Ações Disponíveis' : 'Faça sua escolha para prosseguir'}
                </div>
                {allChoicesLocked && (
                  <div className="p-2.5 sm:p-3 rounded-xl bg-rose-950/80 border border-rose-500/50 text-rose-200 text-xs flex flex-wrap items-center justify-between gap-2 backdrop-blur-md">
                    <span className="flex items-center gap-2 min-w-0">
                      <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                      <span>
                        Nenhuma escolha disponível neste estado (variáveis ou itens insuficientes). Use/combine itens na mochila ou retroceda uma etapa.
                      </span>
                    </span>
                    {rollbackStack.length > 0 && (
                      <button
                        type="button"
                        onClick={handleRollback}
                        className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 font-semibold shrink-0"
                      >
                        Rollback
                      </button>
                    )}
                  </div>
                )}
                {sceneChoicesState.visibleChoices.length > 0 && (
                  <div className="grid grid-cols-1 gap-2 max-h-[34dvh] sm:max-h-[38dvh] overflow-y-auto pr-1">
                    {sceneChoicesState.visibleChoices.map(({ choice, lock }) => {
                      const isEnabled = !lock.isLocked;
                      return (
                        <button
                          key={choice.id}
                          onClick={() => handleSelectChoice(choice)}
                          disabled={!isEnabled}
                          className={`group w-full p-3 sm:p-3.5 rounded-xl border text-left transition-all duration-200 flex flex-wrap items-center justify-between gap-2 sm:gap-3 ${
                            isEnabled
                              ? 'bg-slate-900/92 hover:bg-slate-800/95 border-slate-700 hover:border-amber-500/80 shadow-lg hover:shadow-amber-500/10 cursor-pointer'
                              : 'bg-slate-950/85 border-slate-800 text-slate-500 cursor-not-allowed opacity-70'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`w-6 h-6 rounded-md flex items-center justify-center text-xs shrink-0 font-bold ${
                                isEnabled
                                  ? 'bg-amber-500/20 text-amber-400 group-hover:bg-amber-400 group-hover:text-black'
                                  : 'bg-slate-800 text-slate-500'
                              }`}
                            >
                              {isEnabled ? <ChevronRight className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                            </div>
                            <span className={`text-sm sm:text-base font-medium ${isEnabled ? 'text-slate-100 group-hover:text-white' : 'text-slate-400'}`}>
                              {interpolateVariables(choice.text, variables, project.variables)}
                            </span>
                          </div>

                          {/* Preview effects or lock reason */}
                          <div className="flex flex-wrap items-center gap-1.5 ml-auto">
                            {!isEnabled && lock.reason && (
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded text-rose-300 bg-rose-950/85 border border-rose-800/40 flex items-center gap-1">
                                <Lock className="w-3 h-3 shrink-0" />
                                <span>{lock.reason}</span>
                              </span>
                            )}

                            {choice.itemRewards && choice.itemRewards.length > 0 && isEnabled && (
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded text-emerald-300 bg-emerald-950/60 border border-emerald-800/40">
                                🎁 Recompensa
                              </span>
                            )}

                            {choice.previewEffectText && difficulty !== 'hard' && (
                              <span
                                className={`text-[11px] font-medium px-2 py-0.5 rounded ${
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
                )}
              </div>
            )}

            {/* If in PAC mode and dialogue is dismissed or already skipped on revisit: show author-configured PAC state bar (no forced generic phrase) */}
            {isPacMode && (pacDialogueDismissed || !currentDialogue) ? (
              (pacStatus.activeMessage || currentDialogue) ? (
                <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/90 border border-slate-800/80 px-3.5 py-2 rounded-xl backdrop-blur-md shadow-lg text-xs">
                  {pacStatus.activeMessage ? (
                    <div className={`flex items-center gap-2 font-medium ${
                      pacStatus.messageKind === 'completed'
                        ? 'text-emerald-300'
                        : pacStatus.messageKind === 'confrontation'
                        ? 'text-rose-300'
                        : 'text-amber-300'
                    }`}>
                      <MousePointer className={`w-3.5 h-3.5 shrink-0 ${
                        pacStatus.messageKind === 'completed' ? 'text-emerald-400' : 'text-amber-400 animate-pulse'
                      }`} />
                      <span>{interpolateVariables(pacStatus.activeMessage, variables, project.variables)}</span>
                    </div>
                  ) : (
                    <span />
                  )}
                  {currentDialogue && (
                    <button
                      onClick={() => setPacDialogueDismissed(false)}
                      className="text-[11px] font-semibold text-slate-300 hover:text-white bg-slate-900 hover:bg-slate-800 px-3 py-1 rounded-lg transition-colors border border-slate-700 ml-auto"
                    >
                      Rever Diálogo
                    </button>
                  )}
                </div>
              ) : null
            ) : (
              /* Main ADV Dialogue Box anchored to bottom */
              <div
                onClick={handleAdvanceDialogue}
                onWheel={(e) => {
                  if (e.deltaY < -25 && rollbackStack.length > 0) handleRollback();
                }}
                className={`group cursor-pointer relative p-4 sm:p-5 transition-colors ${dialogueBoxStyleClasses}`}
              >
                {/* Speaker Nameplate */}
                {currentDialogue?.speaker && (
                  <div className={`absolute -top-3.5 left-4 sm:left-6 font-bold px-3.5 sm:px-4 py-0.5 text-xs tracking-wide uppercase shadow-md flex items-center gap-1.5 ${speakerBadgeClasses}`}>
                    <span>{currentDialogue.speaker}</span>
                    {currentDialogue.expression && currentDialogue.expression !== 'neutral' && (
                      <span className="text-[10px] font-normal opacity-80">({currentDialogue.expression})</span>
                    )}
                  </div>
                )}

                {/* Dialogue Prose */}
                <div className="mt-1.5 min-h-[3.5rem] sm:min-h-[4.25rem] flex flex-col justify-between">
                  <p className="text-sm sm:text-lg text-slate-100 leading-relaxed font-normal max-h-[20dvh] overflow-y-auto pr-1 whitespace-pre-wrap">
                    {currentDialogue ? displayedText : 'Nenhum diálogo exibível neste estado.'}
                    {isTyping && currentDialogue && <span className="inline-block w-1.5 h-4 ml-1 bg-amber-400 animate-pulse" />}
                  </p>

                  {/* Advance Hint & PAC Exploration Button */}
                  <div className="flex flex-wrap items-center justify-between gap-2 mt-2.5 pt-2 border-t border-slate-800/60 text-xs text-slate-400 select-none">
                    <span className="text-[11px] text-slate-400">
                      {canShowChoices && currentScene?.choices?.length
                        ? allChoicesLocked
                          ? 'Nenhuma escolha disponível neste estado — use a mochila ou volte'
                          : 'Escolha uma opção acima'
                        : 'Clique ou [Espaço] para avançar · [←] Voltar'}
                    </span>

                    <div className="flex items-center gap-2 sm:gap-3 ml-auto">
                      {isPacMode && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setPacDialogueDismissed(true);
                          }}
                          className="py-1 px-2.5 sm:px-3 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-lg transition-colors flex items-center gap-1 shadow-sm"
                        >
                          <span>Explorar Cenário (PAC)</span>
                          <MousePointer className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <span className="font-mono text-slate-400">
                        {Math.min(dialogueIndex + 1, currentScene?.dialogues.length || 1)}/{currentScene?.dialogues.length || 1}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
        )
      )}

      {/* Interactive Inventory & Attributes Footer HUD (globally accessible across all scenes & modes when enabled) */}
      {!isUiHidden && showInventoryFooter && (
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

      {/* Attributes Sheet Drawer (scrollable + strictly visibleToPlayer only) */}
      {showAttributesSheet && (
        <div className="fixed inset-y-0 right-0 z-50 w-full max-w-xs sm:w-80 h-[100dvh] bg-slate-900/95 border-l border-slate-800 p-5 sm:p-6 shadow-2xl backdrop-blur-md flex flex-col">
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-800 shrink-0">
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

          <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3">
            {visibleVariables.length === 0 ? (
              <div className="text-xs text-slate-400 text-center py-8">
                Nenhum atributo visível ao jogador configurado neste jogo.
              </div>
            ) : (
              visibleVariables.map((v) => {
                const val = variables[v.key] ?? v.initialValue;
                const min = v.min ?? 0;
                const max = v.max ?? 10;
                const range = max - min;
                const percentage = Math.max(0, Math.min(100, ((val - min) / (range || 1)) * 100));

                return (
                  <div key={v.id} className="p-3 bg-slate-950/60 rounded-xl border border-slate-800">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-medium text-slate-200 truncate">{v.name}</span>
                      <span className="font-mono text-xs font-bold text-amber-400 shrink-0">{val}</span>
                    </div>
                    {v.description && (
                      <p className="text-[11px] text-slate-400 mb-2">{v.description}</p>
                    )}
                    {/* Bar indicator */}
                    <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                      <div
                        className="h-full transition-all duration-300"
                        style={{
                          width: `${percentage}%`,
                          backgroundColor: v.color || '#f59e0b',
                        }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="pt-4 mt-4 border-t border-slate-800 text-[11px] text-slate-400 text-center shrink-0">
            Suas decisões influenciam diretamente estas métricas e determinam o desfecho da história.
          </div>
        </div>
      )}

      {/* Backlog Modal */}
      {showBacklog && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full max-h-[88dvh] flex flex-col shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between p-4 sm:p-5 border-b border-slate-800 shrink-0">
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

            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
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

            <div className="p-4 border-t border-slate-800 flex justify-end shrink-0">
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

      {/* Developer Debug HUD Drawer */}
      {showDebugHud && (
        <div className="fixed inset-y-0 left-0 z-50 w-full max-w-sm sm:w-96 h-[100dvh] bg-slate-950/95 border-r border-cyan-800/60 p-4 sm:p-5 shadow-2xl backdrop-blur-md flex flex-col">
          <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-800 shrink-0">
            <div className="flex items-center gap-2">
              <Bug className="w-4 h-4 text-cyan-400" />
              <h3 className="text-sm font-semibold text-white">Debug HUD (Playtest ao Vivo)</h3>
            </div>
            <button
              onClick={() => setShowDebugHud(false)}
              className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-5 text-xs">
            {/* Scene Jumper */}
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Saltar para Cena
              </label>
              <select
                value={currentSceneId}
                onChange={(e) => transitionToScene(e.target.value)}
                className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-slate-100 outline-none focus:border-cyan-400"
              >
                {project.scenes.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    {sc.title} ({sc.id})
                  </option>
                ))}
              </select>
            </div>

            {/* Variables Tweak (Includes internal variables + direct numeric input) */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Variáveis em Tempo Real
                </span>
                {project.variables.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setVariables(buildInitialVariables(project))}
                    className="text-[10px] px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300"
                  >
                    Resetar Vars
                  </button>
                )}
              </div>
              <div className="space-y-2">
                {project.variables.length === 0 ? (
                  <p className="text-slate-500 italic">Nenhuma variável declarada.</p>
                ) : (
                  project.variables.map((v) => {
                    const val = variables[v.key] ?? v.initialValue;
                    const isInternal = !isVariableVisibleToPlayer(v);
                    return (
                      <div
                        key={v.id}
                        className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-900 border border-slate-800"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-slate-200 flex items-center gap-1.5 flex-wrap">
                            <span className="truncate">{v.name}</span>
                            {isInternal && (
                              <span className="text-[9px] px-1.5 py-0.2 rounded bg-purple-950 text-purple-300 border border-purple-700/50 font-semibold">
                                Interna · Só Debug
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] font-mono text-slate-500">{v.key}</div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setVariables((prev) => ({ ...prev, [v.key]: (prev[v.key] ?? v.initialValue) - 1 }))
                            }
                            className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
                            title="Diminuir 1"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <input
                            type="number"
                            value={val}
                            onChange={(e) => {
                              const parsed = Number(e.target.value);
                              if (!Number.isNaN(parsed)) {
                                setVariables((prev) => ({ ...prev, [v.key]: parsed }));
                              }
                            }}
                            className="w-14 px-1 py-0.5 rounded bg-slate-950 border border-slate-700 text-center font-mono font-bold text-amber-400 outline-none focus:border-cyan-400"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setVariables((prev) => ({ ...prev, [v.key]: (prev[v.key] ?? v.initialValue) + 1 }))
                            }
                            className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
                            title="Aumentar 1"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Inventory Toggles (strictly mutates inventory[], independent of narrative events/hotspots) */}
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                Itens da Mochila
              </div>
              <p className="text-[10px] text-slate-500 mb-2">
                Altera apenas a posse real na mochila (sem simular eventos de cena ou hotspots).
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(project.items || []).length === 0 ? (
                  <p className="text-slate-500 italic">Nenhum item no catálogo.</p>
                ) : (
                  (project.items || []).map((item) => {
                    const owned = inventory.includes(item.id);
                    return (
                      <button
                        type="button"
                        key={item.id}
                        onClick={() =>
                          setInventory((prev) =>
                            owned ? prev.filter((id) => id !== item.id) : [...prev, item.id]
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors ${
                          owned
                            ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        {owned ? '✓ ' : '+ '}
                        {item.name}
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Live Conditional Dialogues Status */}
            {currentScene && (currentScene.dialogues || []).some((d) => d.condition || d.requiredItemId) && (
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Diálogos Condicionais desta Cena
                </div>
                <div className="space-y-1.5">
                  {currentScene.dialogues
                    .map((d, dIdx) => ({ d, dIdx }))
                    .filter(({ d }) => Boolean(d.condition || d.requiredItemId))
                    .map(({ d, dIdx }) => {
                      const active = shouldDisplayDialogue(d, variables, inventory);
                      return (
                        <div key={d.id} className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-[11px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-200 truncate">
                              #{dIdx + 1} · {d.speaker}
                            </span>
                            <span className={active ? 'text-emerald-400 font-semibold' : 'text-slate-500'}>
                              {active ? 'Exibível' : 'Ignorado pela regra'}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400 truncate mt-0.5">{d.text}</div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {/* Choice Locks & Visibility Diagnosis */}
            {currentScene && currentScene.choices && currentScene.choices.length > 0 && (
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Estado das Escolhas desta Cena
                </div>
                <div className="space-y-1.5">
                  {sceneChoicesState.evaluated.map(({ choice, lock, visible }) => (
                    <div
                      key={choice.id}
                      className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-[11px]"
                    >
                      <div className="font-medium text-slate-200 truncate">{choice.text}</div>
                      <div className={lock.isLocked ? (visible ? 'text-amber-400' : 'text-rose-400') : 'text-emerald-400'}>
                        {!lock.isLocked
                          ? 'Desbloqueada (Visível)'
                          : visible
                          ? `Bloqueada (Exibida desabilitada): ${lock.reason}`
                          : `Bloqueada (Oculta por padrão): ${lock.reason}`}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* PAC Hotspots Diagnosis & Independent State Reset */}
            {currentScene && currentScene.hotspots && currentScene.hotspots.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Hotspots Point &amp; Click
                  </span>
                  {triggeredHotspots.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setTriggeredHotspots([])}
                      className="text-[10px] px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-amber-300"
                    >
                      Reativar Hotspots
                    </button>
                  )}
                </div>
                <div className="space-y-1.5">
                  {currentScene.hotspots.map((h) => {
                    const consumed = Boolean(h.consumedOnce && triggeredHotspots.includes(h.id));
                    const missingItem = Boolean(h.requiredItemId && !inventory.includes(h.requiredItemId));
                    return (
                      <div key={h.id} className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-[11px]">
                        <div className="font-medium text-slate-200 truncate">{h.title}</div>
                        <div className={consumed ? 'text-slate-500' : missingItem ? 'text-rose-400' : 'text-emerald-400'}>
                          {consumed
                            ? 'Consumido (evento narrativo já disparado)'
                            : missingItem
                            ? `Trancado: requer item "${h.requiredItemId}"`
                            : 'Disponível para interação'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modals */}
      {renderSavesModal()}
      {renderSettingsModal()}
      {renderEndingsModal()}
    </div>
  );

  // Helper Modal: Save & Load Slots (1 independent autosave + 6 manual slots, no spoilers)
  function renderSavesModal() {
    if (viewMode !== 'SAVES_MODAL') return null;
    const allSlots = getSaveSlots(project.id);
    const autosave = allSlots.find(
      (s) => s.slotNumber === AUTOSAVE_SLOT_NUMBER || s.saveType === 'auto'
    );
    const manualSlotNumbers = Array.from({ length: MANUAL_SAVE_SLOT_COUNT }, (_, idx) => idx + 1);
    const canSaveHere = savesReturnViewMode === 'PLAYING';

    const closeModal = () => {
      setConfirmSaveAction(null);
      setViewMode(savesReturnViewMode);
    };

    const renderSlotCard = (slotNum: number, save: VNSaveState | undefined, isAuto: boolean) => {
      const thumbUrl = save ? resolveSaveThumbnail(save) : null;
      const isConfirmingOverwrite =
        confirmSaveAction?.type === 'overwrite' && confirmSaveAction.slotNumber === slotNum;
      const isConfirmingDelete =
        confirmSaveAction?.type === 'delete' && confirmSaveAction.slotNumber === slotNum;
      const formattedDate = save ? new Date(save.timestamp).toLocaleDateString('pt-BR') : '';
      const formattedTime = save
        ? new Date(save.timestamp).toLocaleTimeString('pt-BR', {
            hour: '2-digit',
            minute: '2-digit',
          })
        : '';

      return (
        <div
          key={isAuto ? 'auto' : slotNum}
          className={`p-3 sm:p-3.5 rounded-xl border transition-colors ${
            isAuto
              ? 'border-sky-500/40 bg-sky-950/20'
              : save
              ? 'border-slate-700/80 bg-slate-950/65'
              : 'border-slate-800/80 bg-slate-950/35'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            {/* Thumbnail + Slot Badge */}
            <div className="relative w-full sm:w-28 aspect-video rounded-lg overflow-hidden bg-slate-900 border border-slate-800 shrink-0 flex items-center justify-center">
              {thumbUrl ? (
                <img
                  src={thumbUrl}
                  alt={save?.sceneTitle || 'Miniatura da cena'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = ASSET_MANSION;
                  }}
                />
              ) : (
                <ImageIcon className="w-5 h-5 text-slate-700" />
              )}
              <span
                className={`absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded font-mono text-[10px] font-bold shadow ${
                  isAuto
                    ? 'bg-sky-500 text-slate-950'
                    : 'bg-slate-950/90 text-amber-400 border border-slate-700'
                }`}
              >
                {isAuto ? 'AUTO' : String(slotNum).padStart(2, '0')}
              </span>
            </div>

            {/* Metadata (Strictly spoiler-free: slot, scene title, date, time, play duration) */}
            <div className="flex-1 min-w-0 space-y-1">
              {save ? (
                <>
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-sm font-semibold text-white truncate">
                      {save.sceneTitle || 'Cena'}
                    </span>
                    {isAuto && (
                      <span className="text-[10px] font-semibold text-sky-300 bg-sky-950/80 border border-sky-700/50 px-1.5 py-0.5 rounded shrink-0">
                        Automático
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                    <span>{formattedDate} às {formattedTime}</span>
                    <span className="inline-flex items-center gap-1 font-mono text-amber-300/90">
                      <Clock className="w-3 h-3 shrink-0" />
                      <span>{formatPlayTime(save.playTimeSeconds)}</span>
                    </span>
                  </div>
                </>
              ) : (
                <div className="text-xs text-slate-500 italic py-1">
                  {isAuto ? 'Nenhum salvamento automático registrado ainda.' : `Slot ${String(slotNum).padStart(2, '0')} vazio`}
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex flex-wrap items-center gap-2 shrink-0 sm:justify-end">
              {!isAuto && savesModalMode === 'save' && canSaveHere && (
                <button
                  type="button"
                  onClick={() => {
                    if (save) {
                      setConfirmSaveAction({ type: 'overwrite', slotNumber: slotNum });
                    } else {
                      executeManualSave(slotNum);
                    }
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors flex items-center gap-1"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{save ? 'Sobrescrever' : 'Salvar'}</span>
                </button>
              )}

              {save && (
                <button
                  type="button"
                  onClick={() => loadSaveState(save)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1 ${
                    savesModalMode === 'load' || isAuto
                      ? 'text-slate-950 bg-amber-400 hover:bg-amber-300'
                      : 'text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700'
                  }`}
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>Carregar</span>
                </button>
              )}

              {save && (
                <button
                  type="button"
                  onClick={() => setConfirmSaveAction({ type: 'delete', slotNumber: slotNum })}
                  className="p-2 text-slate-400 hover:text-rose-400 rounded-lg hover:bg-rose-950/40 border border-transparent hover:border-rose-800/50 transition-colors"
                  title="Excluir salvamento"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Inline Confirmation Banner (Overwrite / Delete) */}
          {(isConfirmingOverwrite || isConfirmingDelete) && (
            <div className={`mt-3 p-2.5 rounded-lg border flex flex-wrap items-center justify-between gap-2 text-xs ${
              isConfirmingDelete
                ? 'bg-rose-950/60 border-rose-500/50 text-rose-200'
                : 'bg-amber-950/60 border-amber-500/50 text-amber-200'
            }`}>
              <span className="flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isConfirmingDelete
                    ? `Excluir permanentemente ${isAuto ? 'o Autosave' : `o Slot ${String(slotNum).padStart(2, '0')}`}?`
                    : `Substituir o progresso salvo no Slot ${String(slotNum).padStart(2, '0')} (${save?.sceneTitle})?`}
                </span>
              </span>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => setConfirmSaveAction(null)}
                  className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() =>
                    isConfirmingDelete
                      ? executeDeleteSave(slotNum)
                      : executeManualSave(slotNum)
                  }
                  className={`px-2.5 py-1 rounded font-bold text-white ${
                    isConfirmingDelete
                      ? 'bg-rose-600 hover:bg-rose-500'
                      : 'bg-amber-600 hover:bg-amber-500'
                  }`}
                >
                  {isConfirmingDelete ? 'Confirmar Exclusão' : 'Confirmar Sobrescrita'}
                </button>
              </div>
            </div>
          )}
        </div>
      );
    };

    return (
      <div className="fixed inset-0 z-50 bg-slate-950/88 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full max-h-[90dvh] flex flex-col p-4 sm:p-6 shadow-2xl overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-800 shrink-0">
            <div className="flex items-center gap-2">
              {savesModalMode === 'save' ? (
                <Save className="w-4 h-4 text-amber-400" />
              ) : (
                <FolderOpen className="w-4 h-4 text-amber-400" />
              )}
              <h3 className="text-sm font-semibold text-white">
                {savesModalMode === 'save' ? 'Salvar Progresso' : 'Carregar Jogo Salvo'}
              </h3>
            </div>

            <div className="flex items-center gap-2">
              {canSaveHere && (
                <div className="inline-flex rounded-lg bg-slate-950 border border-slate-800 p-0.5 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmSaveAction(null);
                      setSavesModalMode('save');
                    }}
                    className={`px-2.5 py-1 rounded-md transition-colors ${
                      savesModalMode === 'save'
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Salvar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmSaveAction(null);
                      setSavesModalMode('load');
                    }}
                    className={`px-2.5 py-1 rounded-md transition-colors ${
                      savesModalMode === 'load'
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Carregar
                  </button>
                </div>
              )}
              <button
                onClick={closeModal}
                className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800"
                title="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="space-y-2.5 flex-1 min-h-0 overflow-y-auto pr-1">
            {(autosave || autosaveEnabled) && (
              <div className="space-y-1.5 pb-2 border-b border-slate-800/70">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                  Salvamento Automático (Independente)
                </div>
                {renderSlotCard(AUTOSAVE_SLOT_NUMBER, autosave, true)}
              </div>
            )}

            <div className="space-y-2 pt-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Slots Manuais ({manualSlotNumbers.length} independentes)
              </div>
              {manualSlotNumbers.map((slotNum) => {
                const save = allSlots.find(
                  (s) => s.slotNumber === slotNum && s.saveType !== 'auto'
                );
                return renderSlotCard(slotNum, save, false);
              })}
            </div>
          </div>

          <div className="pt-3 mt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <span className="text-[11px] text-slate-500">
              {autosaveEnabled
                ? 'Autosave ativado · Dados isolados localmente por projeto.'
                : 'Autosave desativado pelo autor · Use os slots manuais.'}
            </span>
            <button
              onClick={closeModal}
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
      <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 shadow-2xl">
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
              Salvar &amp; Fechar
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Helper Modal: Endings & Collectible CG Gallery
  function renderEndingsModal() {
    if (viewMode !== 'ENDINGS_GALLERY') return null;

    const cgScenes = project.scenes.filter((s) => s.isCollectibleCG);

    return (
      <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full max-h-[90dvh] flex flex-col p-5 sm:p-6 shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-400" />
              <h3 className="text-sm font-semibold text-white">
                Galeria do Jogo
              </h3>
            </div>
            <button
              onClick={() => setViewMode('TITLE')}
              className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Tabs: Finais vs CGs */}
          <div className="flex items-center gap-2 mb-4">
            <button
              onClick={() => setGalleryTab('endings')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                galleryTab === 'endings'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              <Award className="w-3.5 h-3.5" />
              <span>Finais ({unlockedEndings.length}/{project.endings.length})</span>
            </button>
            <button
              onClick={() => setGalleryTab('cgs')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                galleryTab === 'cgs'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Ilustrações / CGs ({unlockedCGs.length}/{cgScenes.length})</span>
            </button>
          </div>

          {galleryTab === 'endings' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1 min-h-0 overflow-y-auto pr-1">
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
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1 min-h-0 overflow-y-auto pr-1">
              {cgScenes.length === 0 ? (
                <div className="col-span-full text-center text-xs text-slate-500 py-10">
                  Nenhuma cena marcada como CG Colecionável neste projeto.
                </div>
              ) : (
                cgScenes.map((cg) => {
                  const isUnlocked = unlockedCGs.includes(cg.id);
                  const cgImg = getSceneBackground(cg.background);
                  return (
                    <div
                      key={cg.id}
                      className={`rounded-xl border overflow-hidden ${
                        isUnlocked
                          ? 'bg-slate-950/80 border-amber-500/40'
                          : 'bg-slate-950/30 border-slate-800 opacity-60'
                      }`}
                    >
                      <div className="aspect-video bg-slate-950 flex items-center justify-center relative">
                        {isUnlocked ? (
                          <img
                            src={cgImg}
                            alt={cg.cgTitle || cg.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Lock className="w-6 h-6 text-slate-600" />
                        )}
                      </div>
                      <div className="p-3">
                        <div className="text-xs font-semibold text-white">
                          {isUnlocked ? cg.cgTitle || cg.title : '??? CG Bloqueada'}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {isUnlocked ? cg.title : 'Visite esta cena durante a história para desbloquear.'}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          <div className="pt-4 mt-4 border-t border-slate-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {(unlockedEndings.length > 0 || unlockedCGs.length > 0) && (
                confirmClearGallery ? (
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-rose-300">Zerar finais e CGs salvos?</span>
                    <button
                      type="button"
                      onClick={() => {
                        const res = clearUnlockedGalleries(project.id);
                        setUnlockedEndings([]);
                        setUnlockedCGs([]);
                        setConfirmClearGallery(false);
                        setFloatingNotification(
                          res.ok ? 'Galeria de finais e CGs limpa.' : res.error || 'Falha ao limpar galeria.'
                        );
                        setTimeout(() => setFloatingNotification(null), 3000);
                      }}
                      className="px-2.5 py-1 text-[11px] font-bold bg-rose-600 hover:bg-rose-500 text-white rounded-lg transition-colors"
                    >
                      Confirmar Limpeza
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearGallery(false)}
                      className="px-2 py-1 text-[11px] text-slate-400 hover:text-white"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClearGallery(true)}
                    className="px-3 py-1.5 text-xs font-medium text-rose-300 bg-rose-950/50 hover:bg-rose-900/60 border border-rose-800/50 rounded-lg transition-colors flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Limpar Galeria</span>
                  </button>
                )
              )}
            </div>

            <button
              onClick={() => {
                setConfirmClearGallery(false);
                setViewMode('TITLE');
              }}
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
