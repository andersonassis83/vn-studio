/**
 * VN Studio - Visual Novel Data Structures & Interfaces
 */

export type ComparisonOperator = '>=' | '<=' | '==' | '!=' | '>' | '<';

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
  condition?: VNVariableCondition; // If set, only selectable if condition met
  conditionFailedMessage?: string; // Optional tooltip explaining why choice is locked
  previewEffectText?: string; // Optional hint like "[+2 Coragem]"
}

export type VNWeatherEffect = 'none' | 'rain' | 'snow' | 'fog' | 'embers' | 'vignette';

export type StagePosition = 'far-left' | 'left' | 'center' | 'right' | 'far-right';

export interface VNCharacterOnStage {
  id: string;
  characterId: string; // references PRESET_CHARACTERS id or custom
  name: string;
  characterImage?: string;
  position: StagePosition;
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
}

export interface VNScene {
  id: string;
  title: string;
  background: string; // preset ID ('mansion', 'cafe', etc.) or image URL or data URI
  backgroundType?: 'image' | 'video' | 'gif';
  bgmTheme?: string; // preset theme ID ('theme_mystery', 'theme_cafe', etc.) or audio URL
  weatherEffect?: VNWeatherEffect; // rain, snow, fog, embers, vignette
  charactersOnStage?: VNCharacterOnStage[]; // Multiple characters interacting on stage
  customLayers?: VNStageLayer[]; // Custom PNG/GIF/Video layers with alpha transparency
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
  category?: 'affinity' | 'stat' | 'karma' | 'flag';
  color?: string;
}

export interface VNTitleScreen {
  title: string;
  subtitle: string;
  background: string; // image URL or preset token
  bgmTheme: string; // preset theme ID or audio URL
  startButtonText: string;
  continueButtonText: string;
  showEndingsGallery: boolean;
  showSettings: boolean;
  themeColor: string; // Hex or color key
}

export interface VNProjectSettings {
  textSpeed: number; // ms per char (e.g. 25ms)
  autoSpeed: number; // ms delay after dialogue
  soundEnabled: boolean;
  bgmVolume: number; // 0 to 1
  sfxVolume: number; // 0 to 1
}

export interface VNProject {
  id: string;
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
