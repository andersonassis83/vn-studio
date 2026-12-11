/**
 * VN Studio - Visual Novel Data Structures & Interfaces
 */

export type ComparisonOperator = '>=' | '<=' | '==' | '!=' | '>' | '<';

export type VNItemCategory = 'key' | 'clue' | 'consumable' | 'collectible' | 'document' | 'tool';

export interface VNInventoryItem {
  id: string; // Unique identifier, e.g. "chave_bronze"
  name: string; // Display name, e.g. "Chave Antiga de Bronze"
  description: string; // Detailed lore description
  icon: string; // Lucide icon key (Key, BookOpen, Compass, Search, Scroll, FlaskConical, Gem, Shield, Coins, Sparkles, etc.)
  imageUrl?: string; // Graphic image representing the item in the inventory (URL or Base64 / SVG data URI)
  category: VNItemCategory;
  quantity?: number;
  usable?: boolean; // Can be used directly from the inventory footer
  useMessage?: string; // Text notification displayed when used
  consumeOnUse?: boolean; // If true, item is removed from inventory upon usage
  variableEffectsOnUse?: Record<string, number>; // Effects on attributes when used e.g. { "sanidade": +3 }
}

export interface VNItemRecipe {
  id: string; // Unique recipe ID
  itemAId: string; // First ingredient item ID
  itemBId: string; // Second ingredient item ID
  resultItemId: string; // Resulting item ID (Item C produced by fusion)
  message?: string; // Message shown when items are fused e.g. "Você combinou a Lupa com o Diário e descobriu um código oculto!"
  consumeIngredients?: boolean; // If true, Item A and Item B are removed from inventory upon fusion (default: true)
  sfx?: string; // Sound effect to play upon fusion, e.g. "chime", "sparkle", "choice"
}

export interface VNVariableCondition {
  variableKey: string;
  operator: ComparisonOperator;
  value: number;
}

export interface VNChoice {
  id: string;
  text: string;
  targetSceneId: string;
  variableEffects?: Record<string, number>; // e.g. { "coragem": 2, "percepcao": -1 }
  condition?: VNVariableCondition; // Legacy single condition
  conditions?: VNVariableCondition[]; // Multi-condition rules
  conditionLogic?: 'all' | 'any'; // Whether all or any condition must match (default: 'all')
  conditionFailedMessage?: string; // Optional tooltip explaining why choice is locked
  previewEffectText?: string; // Optional hint like "[+2 Coragem]"
  itemRewards?: string[]; // Item IDs granted to the player when this choice is selected
  itemRemovals?: string[]; // Item IDs consumed/removed from inventory upon selection
  requiredItemId?: string; // Choice is locked unless player possesses this item
  requiredItemFailedMessage?: string; // Tooltip explaining required item missing
  showWhenLocked?: boolean; // Optional exception: if true, render locked choice disabled with lock reason instead of hiding it (default: false)
}

export type VNWeatherEffect = 'none' | 'rain' | 'snow' | 'fog' | 'embers' | 'vignette';

export type VNSceneTransition = 'none' | 'fade' | 'dissolve' | 'slide-left' | 'slide-right' | 'zoom';

export type VNDialogueMode = 'adv' | 'nvl';

export type VNDialogueBoxStyle = 'glass' | 'classic' | 'cyber' | 'minimal';

export type StagePosition = 'far-left' | 'left' | 'center' | 'right' | 'far-right';

export interface VNCharacterOnStage {
  id: string;
  characterId: string; // references PRESET_CHARACTERS id or custom
  name: string;
  characterImage?: string;
  position: StagePosition;
  customX?: number; // Custom percentage X (0 - 100) for drag-and-drop staging
  customY?: number; // Custom bottom offset percentage (0 - 60)
  expression?: 'neutral' | 'happy' | 'serious' | 'shocked' | 'sad' | 'blush';
  isFlipped?: boolean; // Horizontal flip
  scale?: number; // 0.8 - 1.25
  opacity?: number;
}

export interface VNStageLayer {
  id: string;
  name: string;
  type: 'image' | 'gif' | 'video' | 'particles';
  url: string;
  opacity: number; // 0 to 1
  blendMode?: 'normal' | 'screen' | 'overlay' | 'multiply' | 'soft-light';
  zIndex?: number;
  enabled: boolean;
  loop?: boolean;
}

export interface VNDialogue {
  id: string;
  speaker: string;
  text: string;
  characterId?: string; // e.g. "detective", "helena" or custom image URL
  characterImage?: string; // Custom avatar URL or fallback token
  expression?: 'neutral' | 'happy' | 'serious' | 'shocked' | 'sad' | 'blush';
  position?: 'left' | 'center' | 'right';
  activeCharacterId?: string; // Highlights this character on stage (others are slightly dimmed)
  sfx?: 'click' | 'choice' | 'dramatic' | 'chime' | 'warning' | 'page_turn' | 'typewriter' | 'gate_creak' | 'door_creak' | 'thunder' | 'footsteps' | 'none';
  customSfxUrl?: string;
  textSpeedMultiplier?: number;
  cameraEffect?: 'none' | 'shake' | 'zoom' | 'flash';
  characterAction?: 'none' | 'enter-left' | 'enter-right' | 'fade-in' | 'bounce' | 'shake' | 'exit';
  backgroundOverride?: string; // Mid-scene background switch (TyranoBuilder / Ren'Py style)
  bgmOverride?: string; // Mid-scene BGM switch
  condition?: VNVariableCondition; // If set, dialogue is skipped unless condition is true
  requiredItemId?: string; // If set, dialogue is skipped unless player holds this item
  variableEffects?: Record<string, number>; // Side effects applied when reaching this line
  itemRewardId?: string; // Optional item acquired when this line is spoken
}

export type VNHotspotAction = 'collect_item' | 'change_scene' | 'inspect_dialogue' | 'modify_variables' | 'custom_trigger';

export interface VNHotspot {
  id: string;
  title: string; // Display name e.g. "Quadro Torto", "Passagem Secreta", "Baú Antigo"
  x: number; // 0 to 100 (% of stage width)
  y: number; // 0 to 100 (% of stage height)
  radius?: number; // Hitbox radius in pixels or % (default: 34px)
  actionType: VNHotspotAction;
  customDialogueText?: string; // Observation speech/text shown upon click
  speaker?: string; // Speaker name, e.g. "Arthur" or "Narrador"
  targetSceneId?: string; // Scene to jump to (e.g. secret passage)
  itemRewardId?: string; // Collect item to inventory
  consumedOnce?: boolean; // If true, hotspot disappears/deactivates after being triggered
  variableEffects?: Record<string, number>; // Effects on attributes (+/-)
  requiredItemId?: string; // Locked unless player holds this item
  requiredItemFailedMessage?: string; // Message shown when locked
  sfx?: string; // Sound effect to play, e.g. "door_creak", "chime", "click", "sparkle"
  hintIcon?: string; // Optional icon hint (e.g. "Search", "Key", "Eye", "Sparkles")
}

export interface VNScene {
  id: string;
  title: string;
  mode?: 'novel' | 'point_and_click'; // Scene gameplay mode: standard dialogue VN or interactive Point and Click (PAC)
  dialogueMode?: VNDialogueMode; // 'adv' (bottom box) or 'nvl' (full-screen literary log)
  transition?: VNSceneTransition; // Entry transition animation
  isCollectibleCG?: boolean; // Marks scene background as unlockable CG in gallery
  cgTitle?: string; // Title shown in CG Gallery
  background: string; // preset ID ('mansion', 'cafe', etc.) or image URL or data URI
  backgroundType?: 'image' | 'video' | 'gif';
  bgmTheme?: string; // preset theme ID ('theme_mystery', 'theme_cafe', etc.) or audio URL
  weatherEffect?: VNWeatherEffect; // rain, snow, fog, embers, vignette
  charactersOnStage?: VNCharacterOnStage[]; // Multiple characters interacting on stage
  customLayers?: VNStageLayer[]; // Custom PNG/GIF/Video layers with alpha transparency
  hotspots?: VNHotspot[]; // Interactive clickable points for Point and Click (PAC) mode
  dialogues: VNDialogue[];
  choices: VNChoice[];
  nextSceneId?: string; // Used if choices is empty and scene flows directly to another
  isEnding?: boolean;
  endingId?: string; // Links to VNEnding
  canvasPosition?: { x: number; y: number }; // 2D coordinates on the Visual Node Canvas
}

export interface VNEnding {
  id: string;
  title: string;
  type: 'good' | 'bad' | 'true' | 'neutral' | 'secret';
  description: string;
  image?: string;
  requiredConditions?: VNVariableCondition[];
}

export interface VNVariable {
  id: string;
  key: string; // unique identifier e.g. "coragem"
  name: string; // display name e.g. "Nível de Coragem"
  initialValue: number;
  min?: number;
  max?: number;
  description?: string;
  visibleToPlayer: boolean;
  showInFooter?: boolean; // Admin controls whether this attribute is pinned to the game's bottom HUD footer
  icon?: string; // Icon key e.g. "Shield", "Flame", "Eye", "Heart", "Brain", "Coins", "Sparkles", "Zap", "Award"
  category?: 'affinity' | 'stat' | 'karma' | 'flag';
  color?: string;
}

export type VNDifficultyMode = 'easy' | 'hard';

export interface VNStudioIntroConfig {
  enabled: boolean;
  videoUrl?: string; // Video URL or path (e.g. '/assets/aistudio/abrain-presentation_a83c4ce6.mp4')
  fallbackDuration?: number; // Duration in ms for default presentation if video fails (default: 3800)
  allowSkip?: boolean; // Can user skip the intro with click or keypress (default: true)
}

export const DEFAULT_STUDIO_INTRO_VIDEO = '/assets/aistudio/abrain-presentation_a83c4ce6.mp4';

export interface VNTitleScreen {
  title: string;
  subtitle: string;
  background: string; // image URL or preset token
  bgmTheme: string; // preset theme ID or audio URL
  startButtonText: string;
  continueButtonText: string;
  showEndingsGallery: boolean;
  showSettings: boolean;
  showDifficultySelector?: boolean; // Admin can add a difficulty selector on the title screen
  defaultDifficulty?: VNDifficultyMode; // Default difficulty: 'easy' or 'hard'
  themeColor: string; // Hex or color key
  uiStyle?: VNDialogueBoxStyle; // Theme preset for in-game dialogue box
  studioIntro?: VNStudioIntroConfig; // Presentation shown before the title screen
}

export interface VNPlaytestStartTarget {
  sceneId: string;
  dialogueIndex?: number;
  skipIntro?: boolean;
}

export interface VNProjectSettings {
  textSpeed: number; // ms per char (e.g. 25ms)
  autoSpeed: number; // ms delay after dialogue
  soundEnabled: boolean;
  bgmVolume: number; // 0 to 1
  sfxVolume: number; // 0 to 1
  showInventoryFooter?: boolean; // Controls whether footer HUD is displayed
}

export const ENGINE_VERSION = '2.0.0';
export const CURRENT_SCHEMA_VERSION = 2;

export type EditorTabKey =
  | 'CANVAS'
  | 'SCRIPT'
  | 'ASSETS'
  | 'ITEMS'
  | 'VARIABLES'
  | 'TITLE_SCREEN'
  | 'ENDINGS'
  | 'JSON_AI';

export interface EditorLocateTarget {
  tab: EditorTabKey;
  sceneId?: string;
  dialogueId?: string;
  choiceId?: string;
  hotspotId?: string;
  variableKey?: string;
  itemId?: string;
  recipeId?: string;
  endingId?: string;
  subTab?: string;
}

export interface VNProject {
  id: string;
  schemaVersion?: number; // Engine schema version (e.g., 2)
  title: string;
  description: string;
  author: string;
  version: string;
  createdAt: number;
  updatedAt: number;
  thumbnail: string;
  initialSceneId: string;
  titleScreen: VNTitleScreen;
  variables: VNVariable[];
  items?: VNInventoryItem[]; // Catalog of items that can be collected, inspected, and used
  itemRecipes?: VNItemRecipe[]; // Fusion recipes (Item A + Item B = Item C)
  scenes: VNScene[];
  endings: VNEnding[];
  settings: VNProjectSettings;
}

export interface VNSaveState {
  id: string;
  slotNumber: number;
  projectId: string;
  projectTitle: string;
  timestamp: number;
  sceneId: string;
  sceneTitle: string;
  dialogueIndex: number;
  variables: Record<string, number>;
  inventory?: string[]; // IDs of items in player's possession
  triggeredHotspots?: string[]; // IDs of PAC hotspots already triggered
  difficulty?: VNDifficultyMode; // Difficulty mode chosen for this game session
  history: Array<{ speaker: string; text: string }>;
  playTimeSeconds: number;
  thumbnail?: string;
}

export interface VNValidationReport {
  valid: boolean;
  errors: string[];
  warnings: string[];
  fallbacksApplied: Array<{
    field: string;
    item: string;
    reason: string;
    appliedFallback: string;
  }>;
  fixedProject: VNProject;
}
