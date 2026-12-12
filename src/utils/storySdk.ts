/**
 * VN Studio - Story SDK Generator & Offline Package Exporter
 * Produces the complete offline SDK bundle (Schema, Capabilities, Template, Docs, and Valid Examples)
 * synchronized with `src/types/vn.ts` and the current engine version.
 */

import JSZip from 'jszip';
import {
  CURRENT_SCHEMA_VERSION,
  DEFAULT_STUDIO_INTRO_VIDEO,
  ENGINE_VERSION,
  VNProject,
} from '../types/vn';
import { ASSET_CAFE, ASSET_DETECTIVE, ASSET_HELENA, ASSET_MANSION, BGM_THEMES, PRESET_BACKGROUNDS, PRESET_CHARACTERS } from './fallbackRegistry';
import { SAMPLE_PROJECT_VESPER } from '../data/sampleProjects';
import { triggerFileDownload, sanitizeProjectSlug } from './gameExporter';

export interface StorySdkFiles {
  'project.schema.json': string;
  'capabilities.json': string;
  'project.template.json': string;
  'mechanics-reference.md': string;
  'asset-guide.md': string;
  'examples/complete-project.example.json': string;
  'examples/investigation-pac.example.json': string;
  'examples/relationships-affinity.example.json': string;
  'examples/inventory-crafting.example.json': string;
  'examples/conditional-branching.example.json': string;
  'examples/conditional-endings.example.json': string;
  'examples/nvl-literary-mode.example.json': string;
  'examples/expanded-mechanics.example.json': string;
}

/**
 * Generates JSON Schema (Draft 2020-12) strictly matching `VNProject` in `src/types/vn.ts`.
 */
export function generateProjectJsonSchema(): Record<string, unknown> {
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: `https://vn-studio.local/schemas/v${CURRENT_SCHEMA_VERSION}/project.schema.json`,
    title: 'VN Studio Native Project Schema',
    description:
      'Schema oficial e nativo do VN Studio para criação offline de Visual Novels e experiências Point & Click.',
    type: 'object',
    additionalProperties: false,
    required: [
      'id',
      'title',
      'description',
      'author',
      'version',
      'createdAt',
      'updatedAt',
      'thumbnail',
      'initialSceneId',
      'titleScreen',
      'variables',
      'scenes',
      'endings',
      'settings',
    ],
    properties: {
      id: { type: 'string', minLength: 1, description: 'Identificador único do projeto.' },
      schemaVersion: {
        type: 'integer',
        minimum: 1,
        default: CURRENT_SCHEMA_VERSION,
        description: `Versão estrutural do schema da engine (atual: ${CURRENT_SCHEMA_VERSION}).`,
      },
      title: { type: 'string', minLength: 1 },
      description: { type: 'string' },
      author: { type: 'string' },
      version: { type: 'string', pattern: '^\\d+\\.\\d+\\.\\d+.*$' },
      createdAt: { type: 'number' },
      updatedAt: { type: 'number' },
      thumbnail: { type: 'string' },
      initialSceneId: {
        type: 'string',
        minLength: 1,
        description: 'Referência ao `id` da cena inicial em `scenes[]`.',
      },
      titleScreen: { $ref: '#/$defs/VNTitleScreen' },
      variables: {
        type: 'array',
        items: { $ref: '#/$defs/VNVariable' },
      },
      items: {
        type: 'array',
        items: { $ref: '#/$defs/VNInventoryItem' },
      },
      itemRecipes: {
        type: 'array',
        items: { $ref: '#/$defs/VNItemRecipe' },
      },
      scenes: {
        type: 'array',
        minItems: 1,
        items: { $ref: '#/$defs/VNScene' },
      },
      endings: {
        type: 'array',
        minItems: 1,
        items: { $ref: '#/$defs/VNEnding' },
      },
      settings: { $ref: '#/$defs/VNProjectSettings' },
    },
    $defs: {
      ComparisonOperator: {
        type: 'string',
        enum: ['>=', '<=', '==', '!=', '>', '<'],
      },
      VNItemCategory: {
        type: 'string',
        enum: ['key', 'clue', 'consumable', 'collectible', 'document', 'tool'],
      },
      VNItemLifecycle: {
        type: 'string',
        enum: ['permanent', 'disposable'],
      },
      VNLightingPreset: {
        type: 'string',
        enum: ['none', 'warm', 'cold', 'dark', 'sunset', 'emerald', 'crimson', 'noir'],
      },
      VNDialogueRole: {
        type: 'string',
        enum: ['standard', 'intro', 'confrontation', 'conditional', 'ambient'],
      },
      VNFxLayerOp: {
        type: 'object',
        additionalProperties: false,
        required: ['layerId', 'action'],
        properties: {
          layerId: { type: 'string', minLength: 1 },
          action: { type: 'string', enum: ['show', 'hide', 'toggle', 'set_opacity'] },
          opacity: { type: 'number', minimum: 0, maximum: 1 },
        },
      },
      VNFxDirective: {
        type: 'object',
        additionalProperties: false,
        properties: {
          weatherEffect: { $ref: '#/$defs/VNWeatherEffect' },
          lighting: { $ref: '#/$defs/VNLightingPreset' },
          lightingColor: { type: 'string' },
          lightingOpacity: { type: 'number', minimum: 0, maximum: 1 },
          layerOps: {
            type: 'array',
            items: { $ref: '#/$defs/VNFxLayerOp' },
          },
          persistence: { type: 'string', enum: ['scene', 'global', 'dialogue'] },
          durationMs: { type: 'number', minimum: 0 },
          resetFx: { type: 'boolean' },
        },
      },
      VNConditionalTarget: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'targetSceneId'],
        properties: {
          id: { type: 'string', minLength: 1 },
          label: { type: 'string' },
          targetSceneId: { type: 'string', minLength: 1 },
          condition: { $ref: '#/$defs/VNVariableCondition' },
          conditions: {
            type: 'array',
            items: { $ref: '#/$defs/VNVariableCondition' },
          },
          conditionLogic: { type: 'string', enum: ['all', 'any'] },
          requiredItemId: { type: 'string' },
          requiredItemIds: {
            type: 'array',
            items: { type: 'string' },
          },
          requiredHotspotIds: {
            type: 'array',
            items: { type: 'string' },
          },
        },
      },
      VNPacSceneStates: {
        type: 'object',
        additionalProperties: false,
        properties: {
          introMessage: { type: 'string' },
          pendingHint: { type: 'string' },
          confrontationText: { type: 'string' },
          completedMessage: { type: 'string' },
          repeatIntroOnRevisit: { type: 'boolean' },
          hideGenericPrompts: { type: 'boolean' },
        },
      },
      VNExpression: {
        type: 'string',
        enum: ['neutral', 'happy', 'serious', 'shocked', 'sad', 'blush'],
      },
      VNWeatherEffect: {
        type: 'string',
        enum: ['none', 'rain', 'snow', 'fog', 'embers', 'vignette'],
      },
      VNSceneTransition: {
        type: 'string',
        enum: ['none', 'fade', 'dissolve', 'slide-left', 'slide-right', 'zoom'],
      },
      VNDialogueMode: {
        type: 'string',
        enum: ['adv', 'nvl'],
      },
      VNDialogueBoxStyle: {
        type: 'string',
        enum: ['glass', 'classic', 'cyber', 'minimal'],
      },
      StagePosition: {
        type: 'string',
        enum: ['far-left', 'left', 'center', 'right', 'far-right'],
      },
      VNVariableCondition: {
        type: 'object',
        additionalProperties: false,
        required: ['variableKey', 'operator', 'value'],
        properties: {
          variableKey: { type: 'string', minLength: 1, description: 'Referência a `VNVariable.key`.' },
          operator: { $ref: '#/$defs/ComparisonOperator' },
          value: { type: 'number' },
        },
      },
      VNVariable: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'key', 'name', 'initialValue', 'visibleToPlayer'],
        properties: {
          id: { type: 'string', minLength: 1 },
          key: { type: 'string', pattern: '^[a-zA-Z0-9_]+$' },
          name: { type: 'string', minLength: 1 },
          initialValue: { type: 'number' },
          min: {
            type: 'number',
            description: 'Limite mínimo usado apenas como escala visual nos medidores do HUD (não faz clamping na aritmética de runtime).',
          },
          max: {
            type: 'number',
            description: 'Limite máximo usado apenas como escala visual nos medidores do HUD (não faz clamping na aritmética de runtime).',
          },
          description: { type: 'string' },
          visibleToPlayer: { type: 'boolean' },
          showInFooter: { type: 'boolean' },
          icon: { type: 'string' },
          category: { type: 'string', enum: ['affinity', 'stat', 'karma', 'flag'] },
          color: { type: 'string' },
        },
      },
      VNInventoryItem: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'name', 'description', 'icon', 'category'],
        properties: {
          id: { type: 'string', minLength: 1 },
          name: { type: 'string', minLength: 1 },
          description: { type: 'string' },
          icon: { type: 'string' },
          imageUrl: { type: 'string' },
          category: { $ref: '#/$defs/VNItemCategory' },
          lifecycle: {
            $ref: '#/$defs/VNItemLifecycle',
            description: 'Define se o item é permanente ou descartável (quando omitido, deriva de consumeOnUse/category).',
          },
          quantity: {
            type: 'number',
            description: 'Metadado reservado de schema; o runtime atual rastreia IDs únicos de inventário sem empilhamento de cargas.',
          },
          usable: { type: 'boolean' },
          useMessage: { type: 'string' },
          consumeOnUse: { type: 'boolean' },
          variableEffectsOnUse: {
            type: 'object',
            additionalProperties: { type: 'number' },
          },
        },
      },
      VNItemRecipe: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'itemAId', 'itemBId', 'resultItemId'],
        properties: {
          id: { type: 'string', minLength: 1 },
          itemAId: { type: 'string', minLength: 1, description: 'Referência a `VNInventoryItem.id`.' },
          itemBId: { type: 'string', minLength: 1, description: 'Referência a `VNInventoryItem.id`.' },
          resultItemId: { type: 'string', minLength: 1, description: 'Referência a `VNInventoryItem.id`.' },
          message: { type: 'string' },
          consumeIngredients: { type: 'boolean' },
          consumeItemA: { type: 'boolean', description: 'Sobrescreve consumeIngredients para o ingrediente A.' },
          consumeItemB: { type: 'boolean', description: 'Sobrescreve consumeIngredients para o ingrediente B.' },
          sfx: { type: 'string' },
        },
      },
      VNChoice: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'text', 'targetSceneId'],
        properties: {
          id: { type: 'string', minLength: 1 },
          text: { type: 'string', minLength: 1 },
          targetSceneId: { type: 'string', minLength: 1, description: 'Referência a `VNScene.id`.' },
          variableEffects: {
            type: 'object',
            additionalProperties: { type: 'number' },
          },
          condition: { $ref: '#/$defs/VNVariableCondition' },
          conditions: {
            type: 'array',
            items: { $ref: '#/$defs/VNVariableCondition' },
          },
          conditionLogic: { type: 'string', enum: ['all', 'any'] },
          conditionFailedMessage: { type: 'string' },
          previewEffectText: { type: 'string' },
          itemRewards: {
            type: 'array',
            items: { type: 'string', description: 'Referência a `VNInventoryItem.id`.' },
          },
          itemRemovals: {
            type: 'array',
            items: { type: 'string', description: 'Referência a `VNInventoryItem.id`.' },
          },
          requiredItemId: { type: 'string', description: 'Referência a `VNInventoryItem.id`.' },
          requiredItemIds: {
            type: 'array',
            items: { type: 'string', description: 'Referência a `VNInventoryItem.id`.' },
          },
          requiredHotspotIds: {
            type: 'array',
            items: { type: 'string', description: 'Referência a `VNHotspot.id` já acionado.' },
          },
          consumeRequiredItem: { type: 'boolean' },
          requiredItemFailedMessage: { type: 'string' },
          showWhenLocked: {
            type: 'boolean',
            default: false,
            description: 'Se true, exibe a escolha desabilitada com aviso quando bloqueada; por padrão (false/omitido), escolhas indisponíveis são ocultadas do jogador.',
          },
          fxEffects: { $ref: '#/$defs/VNFxDirective' },
        },
      },
      VNCharacterOnStage: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'characterId', 'name', 'position'],
        properties: {
          id: { type: 'string', minLength: 1 },
          characterId: { type: 'string', minLength: 1 },
          name: { type: 'string' },
          characterImage: { type: 'string' },
          position: { $ref: '#/$defs/StagePosition' },
          customX: { type: 'number', minimum: 0, maximum: 100 },
          customY: { type: 'number', minimum: 0, maximum: 60 },
          expression: { $ref: '#/$defs/VNExpression' },
          isFlipped: { type: 'boolean' },
          scale: { type: 'number', minimum: 0.5, maximum: 2 },
          opacity: { type: 'number', minimum: 0, maximum: 1 },
        },
      },
      VNStageLayer: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'name', 'type', 'url', 'opacity', 'enabled'],
        properties: {
          id: { type: 'string', minLength: 1 },
          name: { type: 'string' },
          type: { type: 'string', enum: ['image', 'gif', 'video', 'particles'] },
          url: { type: 'string' },
          opacity: { type: 'number', minimum: 0, maximum: 1 },
          blendMode: { type: 'string', enum: ['normal', 'screen', 'overlay', 'multiply', 'soft-light'] },
          zIndex: { type: 'number' },
          enabled: { type: 'boolean' },
          loop: { type: 'boolean' },
        },
      },
      VNDialogue: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'speaker', 'text'],
        properties: {
          id: { type: 'string', minLength: 1 },
          speaker: { type: 'string' },
          text: { type: 'string' },
          characterId: { type: 'string' },
          characterImage: { type: 'string' },
          expression: { $ref: '#/$defs/VNExpression' },
          position: { type: 'string', enum: ['left', 'center', 'right'] },
          activeCharacterId: { type: 'string' },
          sfx: {
            type: 'string',
            enum: [
              'click',
              'choice',
              'dramatic',
              'chime',
              'warning',
              'page_turn',
              'typewriter',
              'gate_creak',
              'door_creak',
              'thunder',
              'footsteps',
              'none',
            ],
          },
          customSfxUrl: { type: 'string' },
          textSpeedMultiplier: { type: 'number', minimum: 0.2, maximum: 5 },
          cameraEffect: { type: 'string', enum: ['none', 'shake', 'zoom', 'flash'] },
          characterAction: {
            type: 'string',
            enum: ['none', 'enter-left', 'enter-right', 'fade-in', 'bounce', 'shake', 'exit'],
          },
          backgroundOverride: { type: 'string' },
          bgmOverride: { type: 'string' },
          condition: { $ref: '#/$defs/VNVariableCondition' },
          conditions: {
            type: 'array',
            items: { $ref: '#/$defs/VNVariableCondition' },
          },
          conditionLogic: { type: 'string', enum: ['all', 'any'] },
          requiredItemId: { type: 'string', description: 'Referência a `VNInventoryItem.id`.' },
          requiredItemIds: {
            type: 'array',
            items: { type: 'string' },
          },
          requiredHotspotIds: {
            type: 'array',
            items: { type: 'string' },
          },
          variableEffects: {
            type: 'object',
            additionalProperties: { type: 'number' },
          },
          itemRewardId: { type: 'string', description: 'Referência a `VNInventoryItem.id`.' },
          itemRemovals: {
            type: 'array',
            items: { type: 'string' },
          },
          role: { $ref: '#/$defs/VNDialogueRole' },
          once: { type: 'boolean', description: 'Quando true, exibe esta fala apenas uma vez por partida.' },
          fxEffects: { $ref: '#/$defs/VNFxDirective' },
        },
      },
      VNHotspot: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'title', 'x', 'y', 'actionType'],
        properties: {
          id: { type: 'string', minLength: 1 },
          title: { type: 'string', minLength: 1 },
          x: { type: 'number', minimum: 0, maximum: 100 },
          y: { type: 'number', minimum: 0, maximum: 100 },
          radius: { type: 'number', minimum: 10, maximum: 150 },
          actionType: {
            type: 'string',
            enum: ['collect_item', 'change_scene', 'inspect_dialogue', 'modify_variables', 'custom_trigger'],
            description: 'Ação do hotspot. `custom_trigger` executa variável/itemReward/fala opcional e transiciona se `targetSceneId` estiver definido.',
          },
          customDialogueText: { type: 'string' },
          speaker: { type: 'string' },
          targetSceneId: { type: 'string', description: 'Referência a `VNScene.id` (fallback padrão quando nenhum conditionalTarget coincidir).' },
          conditionalTargets: {
            type: 'array',
            items: { $ref: '#/$defs/VNConditionalTarget' },
            description: 'Destinos condicionais avaliados em ordem de prioridade para revisitação dinâmica sem duplicar hotspots.',
          },
          itemRewardId: { type: 'string', description: 'Referência a `VNInventoryItem.id`.' },
          itemRemovals: {
            type: 'array',
            items: { type: 'string' },
          },
          consumeRequiredItem: { type: 'boolean' },
          consumedOnce: { type: 'boolean' },
          variableEffects: {
            type: 'object',
            additionalProperties: { type: 'number' },
          },
          condition: { $ref: '#/$defs/VNVariableCondition' },
          conditions: {
            type: 'array',
            items: { $ref: '#/$defs/VNVariableCondition' },
          },
          conditionLogic: { type: 'string', enum: ['all', 'any'] },
          conditionFailedMessage: { type: 'string' },
          requiredItemId: { type: 'string', description: 'Referência a `VNInventoryItem.id`.' },
          requiredItemIds: {
            type: 'array',
            items: { type: 'string' },
          },
          requiredHotspotIds: {
            type: 'array',
            items: { type: 'string' },
          },
          requiredItemFailedMessage: { type: 'string' },
          showWhenLocked: { type: 'boolean', default: false },
          fxEffects: { $ref: '#/$defs/VNFxDirective' },
          sfx: { type: 'string' },
          hintIcon: { type: 'string' },
        },
      },
      VNScene: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'title', 'background', 'dialogues', 'choices'],
        properties: {
          id: { type: 'string', minLength: 1 },
          title: { type: 'string', minLength: 1 },
          mode: { type: 'string', enum: ['novel', 'point_and_click'] },
          dialogueMode: { $ref: '#/$defs/VNDialogueMode' },
          transition: { $ref: '#/$defs/VNSceneTransition' },
          isCollectibleCG: { type: 'boolean' },
          cgTitle: { type: 'string' },
          background: { type: 'string' },
          backgroundType: { type: 'string', enum: ['image', 'video', 'gif'] },
          bgmTheme: { type: 'string' },
          weatherEffect: { $ref: '#/$defs/VNWeatherEffect' },
          lighting: { $ref: '#/$defs/VNLightingPreset' },
          lightingColor: { type: 'string' },
          lightingOpacity: { type: 'number', minimum: 0, maximum: 1 },
          pacStates: { $ref: '#/$defs/VNPacSceneStates' },
          charactersOnStage: {
            type: 'array',
            items: { $ref: '#/$defs/VNCharacterOnStage' },
          },
          customLayers: {
            type: 'array',
            items: { $ref: '#/$defs/VNStageLayer' },
          },
          hotspots: {
            type: 'array',
            items: { $ref: '#/$defs/VNHotspot' },
          },
          dialogues: {
            type: 'array',
            items: { $ref: '#/$defs/VNDialogue' },
          },
          choices: {
            type: 'array',
            items: { $ref: '#/$defs/VNChoice' },
          },
          nextSceneId: { type: 'string', description: 'Referência a `VNScene.id` quando `choices` for vazio.' },
          isEnding: { type: 'boolean' },
          endingId: { type: 'string', description: 'Referência a `VNEnding.id` quando `isEnding` for true.' },
          canvasPosition: {
            type: 'object',
            additionalProperties: false,
            required: ['x', 'y'],
            properties: {
              x: { type: 'number' },
              y: { type: 'number' },
            },
          },
        },
      },
      VNEnding: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'title', 'type', 'description'],
        properties: {
          id: { type: 'string', minLength: 1 },
          title: { type: 'string', minLength: 1 },
          type: { type: 'string', enum: ['good', 'bad', 'true', 'neutral', 'secret'] },
          description: { type: 'string' },
          image: { type: 'string' },
          requiredConditions: {
            type: 'array',
            items: { $ref: '#/$defs/VNVariableCondition' },
          },
        },
      },
      VNTitleScreen: {
        type: 'object',
        additionalProperties: false,
        required: [
          'title',
          'subtitle',
          'background',
          'bgmTheme',
          'startButtonText',
          'continueButtonText',
          'showEndingsGallery',
          'showSettings',
          'themeColor',
        ],
        properties: {
          title: { type: 'string' },
          subtitle: { type: 'string' },
          background: { type: 'string' },
          bgmTheme: { type: 'string' },
          startButtonText: { type: 'string' },
          continueButtonText: { type: 'string' },
          showEndingsGallery: { type: 'boolean' },
          showSettings: { type: 'boolean' },
          showDifficultySelector: { type: 'boolean' },
          defaultDifficulty: { type: 'string', enum: ['easy', 'hard'] },
          themeColor: { type: 'string' },
          uiStyle: { $ref: '#/$defs/VNDialogueBoxStyle' },
          studioIntro: {
            type: 'object',
            additionalProperties: false,
            required: ['enabled'],
            properties: {
              enabled: { type: 'boolean' },
              videoUrl: { type: 'string' },
              fallbackDuration: { type: 'number' },
              allowSkip: { type: 'boolean' },
            },
          },
        },
      },
      VNProjectSettings: {
        type: 'object',
        additionalProperties: false,
        required: ['textSpeed', 'autoSpeed', 'soundEnabled', 'bgmVolume', 'sfxVolume'],
        properties: {
          textSpeed: { type: 'number', minimum: 5, maximum: 150 },
          autoSpeed: { type: 'number', minimum: 300, maximum: 10000 },
          soundEnabled: { type: 'boolean' },
          bgmVolume: { type: 'number', minimum: 0, maximum: 1 },
          sfxVolume: { type: 'number', minimum: 0, maximum: 1 },
          showInventoryFooter: {
            type: 'boolean',
            description: 'Exibe a barra inferior de atributos e inventário no runtime (padrão: true). Quando false, bloqueia ações in-game de uso e fusão de itens.',
          },
          autosaveEnabled: {
            type: 'boolean',
            description: 'Ativa o salvamento automático independente no slot 0 durante transições, interações, uso e fusão de itens (padrão: true).',
          },
        },
      },
    },
  };
}

/**
 * Generates capabilities.json accurately reflecting supported engine mechanics.
 */
export function generateCapabilitiesManifest(): Record<string, unknown> {
  return {
    engine: 'VN Studio',
    engineVersion: ENGINE_VERSION,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    offlineOnly: true,
    supportedSceneModes: ['novel', 'point_and_click'],
    supportedDialogueModes: ['adv', 'nvl'],
    supportedUiStyles: ['glass', 'classic', 'cyber', 'minimal'],
    supportedTransitions: ['none', 'fade', 'dissolve', 'slide-left', 'slide-right', 'zoom'],
    supportedWeatherEffects: ['none', 'rain', 'snow', 'fog', 'embers', 'vignette'],
    supportedLightingPresets: ['none', 'warm', 'cold', 'dark', 'sunset', 'emerald', 'crimson', 'noir'],
    supportedFxPersistenceModes: ['scene', 'global', 'dialogue'],
    supportedDialogueRoles: ['standard', 'intro', 'confrontation', 'conditional', 'ambient'],
    supportedItemLifecycles: ['permanent', 'disposable'],
    supportedStagePositions: ['far-left', 'left', 'center', 'right', 'far-right'],
    supportedExpressions: ['neutral', 'happy', 'serious', 'shocked', 'sad', 'blush'],
    supportedCameraEffects: ['none', 'shake', 'zoom', 'flash'],
    supportedCharacterActions: ['none', 'enter-left', 'enter-right', 'fade-in', 'bounce', 'shake', 'exit'],
    supportedComparisonOperators: ['>=', '<=', '==', '!=', '>', '<'],
    supportedConditionLogic: ['all', 'any'],
    supportedHotspotActions: [
      'collect_item',
      'change_scene',
      'inspect_dialogue',
      'modify_variables',
      'custom_trigger',
    ],
    supportedItemCategories: ['key', 'clue', 'consumable', 'collectible', 'document', 'tool'],
    supportedEndingTypes: ['good', 'bad', 'true', 'neutral', 'secret'],
    supportedAudio: {
      proceduralSynthBgm: BGM_THEMES.map((t) => t.id),
      proceduralSynthSfx: [
        'click',
        'choice',
        'dramatic',
        'chime',
        'warning',
        'page_turn',
        'typewriter',
        'gate_creak',
        'door_creak',
        'thunder',
        'footsteps',
        'none',
      ],
      customAudioUrls: true,
    },
    supportedPresetAssets: {
      characters: PRESET_CHARACTERS.map((c) => c.id),
      backgrounds: PRESET_BACKGROUNDS.map((b) => b.id),
    },
    supportedFeatures: {
      variableInterpolation: true,
      conditionalDialogues: true,
      oneShotDialogues: true,
      multiConditionChoices: true,
      compoundConditionalHotspots: true,
      dynamicSceneRevisitation: true,
      defaultHiddenLockedChoices: true,
      defaultHiddenLockedHotspots: true,
      perChoiceShowWhenLockedOptIn: true,
      inventoryAndCrafting: true,
      itemLifecyclesPermanentDisposable: true,
      selectiveCraftingConsumption: true,
      spoilerFreeInventoryFilters: true,
      pointAndClickHotspots: true,
      pacSceneStates: true,
      dynamicFxDirectives: true,
      collectibleCgsGallery: true,
      endingsGallery: true,
      rollbackHistory: true,
      multiStageCharacters: true,
      customAlphaLayers: true,
      midSceneOverrides: true,
      studioSplashIntro: true,
      modularImportExport: true,
      headlessRouteSimulator: true,
      strictProjectValidator: true,
      // Explicitly mark mechanics not natively implemented as timed/RNG runtime actions
      randomEvents: false,
      choiceTimers: false,
    },
    supportedExportTargets: [
      'standalone-html5',
      'local-pc-desktop',
      'itch-web-store',
      'youtube-playables',
      'steam-electron-scaffold',
    ],
    runtimeSemantics: {
      variableMinMaxClamping: false,
      variableMinMaxRole: 'ui-gauge-only',
      variableVisibilityIsolation: 'visibleToPlayer === false is excluded from player HUD, footer, end screen, and toasts (visible exclusively in Debug HUD)',
      inventoryModel: 'unique-ids-quantity-reserved',
      inventoryFooterGating: 'showInventoryFooter !== false enables global in-game backpack inspection, use_item, and touch/drag-drop craft actions across all modes',
      lockedChoicesBehavior: 'Choices failing conditions or requiredItemId are hidden by default unless choice.showWhenLocked === true; if all choices are locked, runtime displays explicit blocked-flow notice + Rollback option',
      dialogueLayoutModes: {
        adv: 'Dialogue box and choices anchored at bottom stage region, preserving character and scene visibility',
        nvl: 'Full-screen scrollable literary reader with inline choices',
      },
      customTriggerBehavior: 'Applies variableEffects, itemRewardId, optional customDialogueText, and transitions if targetSceneId is set',
      endingResolutionOrder: ['explicit scene.endingId', 'first ending with satisfied requiredConditions', 'first ending fallback'],
      saveSystem: {
        manualSlots: 6,
        independentAutosaveSlot: 0,
        autosaveConfigurableSetting: 'settings.autosaveEnabled',
        projectIsolatedStorageKey: 'vn_studio_saves_<projectId>',
        legacyMigration: true,
        spoilerFreeMetadata: ['slotNumber', 'sceneTitle', 'date', 'time', 'playTimeSeconds', 'thumbnail'],
        confirmOverwriteAndDelete: true,
      },
      visualAppreciationMode: {
        hidesHudDialogueChoicesHotspots: true,
        keepsBackgroundAndCharactersVisible: true,
        restoreShortcuts: ['KeyH', 'Escape', 'click-overlay'],
        blocksAccidentalAdvanceAndAutoplay: true,
      },
    },
    exportPortability: {
      safeInlineScriptSerialization: true,
      expressionSpritesMaterialized: true,
      zipBundledAssetsFolder: 'assets/',
      preExportPortabilityAudit: true,
      externalHttpUrlsOfflinePortable: false,
    },
  };
}

/**
 * Generates minimal valid VNProject template matching project.schema.json.
 */
export function generateProjectTemplate(): VNProject {
  const now = 1772000000000;
  return {
    id: 'meu_projeto_vn',
    schemaVersion: CURRENT_SCHEMA_VERSION,
    title: 'Minha Visual Novel',
    description: 'Estrutura mínima válida compatível com o VN Studio.',
    author: 'Autor',
    version: '1.0.0',
    createdAt: now,
    updatedAt: now,
    thumbnail: ASSET_MANSION,
    initialSceneId: 'cena_inicial',
    titleScreen: {
      title: 'Minha Visual Novel',
      subtitle: 'Subtítulo da história',
      background: ASSET_MANSION,
      bgmTheme: 'theme_mystery',
      startButtonText: 'Iniciar Jogo',
      continueButtonText: 'Continuar',
      showEndingsGallery: true,
      showSettings: true,
      showDifficultySelector: true,
      defaultDifficulty: 'easy',
      themeColor: '#f59e0b',
      uiStyle: 'glass',
      studioIntro: {
        enabled: true,
        videoUrl: DEFAULT_STUDIO_INTRO_VIDEO,
        fallbackDuration: 3800,
        allowSkip: true,
      },
    },
    variables: [
      {
        id: 'var_coragem',
        key: 'coragem',
        name: 'Coragem',
        initialValue: 0,
        min: 0,
        max: 10,
        description: 'Atributo de exemplo.',
        visibleToPlayer: true,
        showInFooter: true,
        icon: 'Flame',
        category: 'stat',
        color: '#f97316',
      },
    ],
    items: [],
    itemRecipes: [],
    scenes: [
      {
        id: 'cena_inicial',
        title: 'Cena Inicial',
        mode: 'novel',
        dialogueMode: 'adv',
        transition: 'fade',
        background: ASSET_MANSION,
        bgmTheme: 'theme_mystery',
        weatherEffect: 'none',
        dialogues: [
          {
            id: 'dial_1',
            speaker: 'Narrador',
            text: 'Início da narrativa. Sua coragem atual é {coragem}.',
            sfx: 'page_turn',
          },
        ],
        choices: [
          {
            id: 'choice_1',
            text: 'Concluir demonstração',
            targetSceneId: 'cena_final',
            variableEffects: { coragem: 1 },
          },
        ],
        canvasPosition: { x: 80, y: 120 },
      },
      {
        id: 'cena_final',
        title: 'Cena Final',
        mode: 'novel',
        dialogueMode: 'adv',
        transition: 'fade',
        background: ASSET_MANSION,
        bgmTheme: 'theme_peaceful',
        dialogues: [
          {
            id: 'dial_2',
            speaker: 'Narrador',
            text: 'Fim da história exemplo com {coragem} de coragem.',
            sfx: 'chime',
          },
        ],
        choices: [],
        isEnding: true,
        endingId: 'final_1',
        canvasPosition: { x: 460, y: 120 },
      },
    ],
    endings: [
      {
        id: 'final_1',
        title: 'Desfecho Inicial',
        type: 'good',
        description: 'Você completou a estrutura mínima.',
        image: ASSET_MANSION,
      },
    ],
    settings: {
      textSpeed: 24,
      autoSpeed: 1800,
      soundEnabled: true,
      bgmVolume: 0.45,
      sfxVolume: 0.55,
      showInventoryFooter: true,
      autosaveEnabled: true,
    },
  };
}

function generateMechanicsReferenceMarkdown(): string {
  return `# VN Studio — Referência Técnica de Mecânicas (v${ENGINE_VERSION} · Schema v${CURRENT_SCHEMA_VERSION})

Esta referência descreve exclusivamente as mecânicas implementadas no runtime do **VN Studio**, permitindo autoria manual ou geração determinística de projetos por ferramentas e agentes externos via arquivos JSON.

## 1. Estrutura Geral do Projeto (\`VNProject\`)
- \`initialSceneId\`: ID exato de uma cena presente em \`scenes[]\`.
- \`schemaVersion\`: inteiro versionado (atual: \`${CURRENT_SCHEMA_VERSION}\`). Projetos v1 sem o campo são migrados automaticamente na importação.
- \`variables[]\`: atributos numéricos identificados por \`key\` único (ex: \`afinidade\`, \`coragem\`, \`pistas\`).
  - \`visibleToPlayer\`: quando \`false\`, a variável torna-se **interna** e nunca aparece no painel de atributos do jogador, no rodapé, nas notificações nem no resumo final (sendo exibida exclusivamente no Debug HUD).
  - \`showInFooter\`: quando \`true\` (padrão) e \`visibleToPlayer !== false\`, fixa o atributo em chip rápido no rodapé global.
  - **Importante:** \`min\` e \`max\` definem exclusivamente a escala visual das barras no HUD; a aritmética do runtime (\`variableEffects\`, \`variableEffectsOnUse\`) **não** faz *clamping* nesses limites.
- \`items[]\` e \`itemRecipes[]\`: catálogo de itens coletáveis e receitas de fusão (\`itemAId + itemBId -> resultItemId\`). O campo \`quantity\` no item é reservado de schema; o runtime rastreia apenas IDs únicos presentes no inventário (\`inventory: string[]\`).
- \`scenes[]\`: nós da história (Visual Novel padrão ou Point & Click).
- \`endings[]\`: desfechos desbloqueáveis da galeria.

## 2. Cenas & Modos de Execução (\`VNScene\`)
- \`mode\`: \`"novel"\` (padrão) ou \`"point_and_click"\` (ativa \`hotspots[]\` após os diálogos iniciais).
- \`dialogueMode\`:
  - \`"adv"\`: caixa de diálogo e escolhas ancoradas na **região inferior** do palco, preservando a visibilidade dos personagens e cenários.
  - \`"nvl"\`: leitor literário em tela cheia rolável com escolhas incorporadas ao fluxo de leitura.
- \`transition\`: \`"none"\`, \`"fade"\`, \`"dissolve"\`, \`"slide-left"\`, \`"slide-right"\`, \`"zoom"\`.
- \`isCollectibleCG\`: quando \`true\`, desbloqueia automaticamente o plano de fundo da cena na Galeria de CGs ao entrar.
- **Fluxo ao fim dos diálogos**:
  1. Se \`isEnding === true\`, encerra o jogo resolvendo \`endingId\` (ou avaliando \`ending.requiredConditions\`, com fallback para o primeiro final).
  2. Caso contrário, em \`mode: "novel"\`, se \`choices.length > 0\`, exibe as opções disponíveis ao jogador; se \`choices.length === 0\` e \`nextSceneId\` estiver definido, avança diretamente para \`nextSceneId\`.
  3. Em \`mode: "point_and_click"\`, o palco permanece em exploração aguardando interação com os \`hotspots[]\`.

## 3. Diálogos, Direção de Palco & Efeitos (\`VNDialogue\`)
- **Interpolação de Variáveis**: use \`{chave}\` em \`text\` (ou em \`customDialogueText\` de hotspots) para renderizar o valor atual.
- **Diálogos Condicionais**: defina \`condition\` (\`{ variableKey, operator, value }\`, com os 6 operadores \`>=\`, \`<=\`, \`==\`, \`!=\`, \`>\`, \`<\`) e/ou \`requiredItemId\`. Se falso, a linha é ignorada pelo runtime.
- **Efeitos de Linha**: \`variableEffects\` (soma/subtrai atributos ao exibir a fala) e \`itemRewardId\` (entrega item no momento da fala).
- **Direção Dinâmica**: \`backgroundOverride\`, \`bgmOverride\`, \`cameraEffect\` (\`none|shake|zoom|flash\`), \`characterAction\` (\`none|enter-left|enter-right|fade-in|bounce|shake|exit\`).

## 4. Escolhas & Condições Compostas (\`VNChoice\`)
- Suporta trava por item (\`requiredItemId\`) e múltiplas condições em \`conditions[]\` combinadas com \`conditionLogic: "all" | "any"\`.
- **Visibilidade de Escolhas Indisponíveis**:
  - Por padrão, escolhas cujas condições ou item obrigatório não sejam satisfeitos ficam **ocultas** para o jogador.
  - Defina \`showWhenLocked: true\` individualmente quando desejar exibir a escolha desabilitada com o aviso personalizado (\`requiredItemFailedMessage\` ou \`conditionFailedMessage\`).
  - As condições são reavaliadas dinamicamente sempre que o estado (variáveis ou inventário) mudar; se nenhuma escolha estiver disponível na cena, o player exibe alerta explícito com opção de **Rollback**.
- Ao selecionar uma escolha disponível:
  - Aplica \`variableEffects\`;
  - Concede \`itemRewards[]\` (evitando duplicatas);
  - Remove \`itemRemovals[]\` (ex.: consumo de chave);
  - Transiciona para \`targetSceneId\`.

## 5. Exploração Point & Click, Revisitação & Estados (\`VNHotspot\` + \`pacStates\`)
- Coordenadas normalizadas \`x\` e \`y\` de \`0\` a \`100\` (% do palco).
- \`actionType\`: \`collect_item\`, \`change_scene\`, \`inspect_dialogue\`, \`modify_variables\`, \`custom_trigger\`.
- **Condições Compostas**: hotspots (assim como falas e escolhas) suportam \`condition\`, \`conditions[]\`, \`requiredItemId\`, \`requiredItemIds[]\` e \`requiredHotspotIds[]\` com \`conditionLogic: "all" | "any"\`. Por padrão ficam ocultos quando bloqueados; defina \`showWhenLocked: true\` para exibi-los desabilitados com aviso.
- **Revisitação Dinâmica**: use \`conditionalTargets[]\` (avaliados por prioridade determinística) no mesmo hotspot de navegação para conduzir a diferentes estados/cenas conforme eventos, variáveis e inventário, sem duplicar pontos na tela.
- **Consumo Seletivo**: \`consumeRequiredItem: true\` e \`itemRemovals[]\` removem itens descartáveis após cumprir sua função em escolhas, falas ou hotspots.
- **Estados de Cenas PAC (\`pacStates\`)**: configure \`introMessage\`, \`pendingHint\`, \`confrontationText\`, \`completedMessage\`, \`repeatIntroOnRevisit\` e \`hideGenericPrompts\`. Diálogos podem definir \`role\` (\`standard|intro|confrontation|conditional|ambient\`) e \`once: true\` para evitar repetição involuntária.

## 6. Inventário, Ciclo de Vida & Crafting Seletivo (\`VNInventoryItem\` + \`VNItemRecipe\`)
- Quando \`settings.showInventoryFooter !== false\`, a mochila e os atributos fixados permanecem acessíveis globalmente em qualquer modo ou cena (ADV, NVL, PAC, escolhas ou inspeções).
- **Ciclo de Vida**: \`lifecycle: "permanent" | "disposable"\`. Itens descartáveis desaparecem após uso (\`consumeOnUse\` ou \`lifecycle === "disposable"\`).
- **Crafting Seletivo**: em \`itemRecipes[]\`, \`consumeItemA\` e \`consumeItemB\` controlam individualmente o consumo de cada ingrediente (preservando ferramentas permanentes e removendo materiais descartáveis), mantendo compatibilidade com \`consumeIngredients\`. Combinações funcionam em qualquer ordem (\`A+B\` ou \`B+A\`).
- **Organização sem Spoilers**: a mochila possui filtros por categoria e badges neutros (\`Permanente\`, \`Descartável\`, \`Usável\`, \`Combinável\`) sem revelar antecipadamente pares de receita.
- **Dependência de \`settings.showInventoryFooter\`**: quando definido como \`false\`, o rodapé de atributos e mochila é ocultado e o jogador **não** consegue usar itens nem executar fusões in-game (respeitado tanto pelo Player quanto pelo HTML exportado e Simulador Headless).
- **Sistema de Salvamentos & Autosave**: o Player Runtime (preview e HTML exportado) disponibiliza **6 slots manuais independentes (01–06)** mais **1 slot de autosave independente (00)** controlado por \`settings.autosaveEnabled\` (padrão: \`true\`). Os metadados exibem apenas slot, título da cena, data, horário, tempo de gameplay e miniatura (sem variáveis internas ou spoilers), com isolamento por \`projectId\`, migração automática de saves legados e confirmações antes de sobrescrever ou excluir.
- **Modo de Apreciação Visual**: tecla \`H\` ou botão de ocultar esconde HUD, caixa de diálogo, escolhas e hotspots mantendo cenário e personagens visíveis; clicar na tela ou pressionar \`H\`/\`Esc\` restaura a interface sem avançar diálogos ou ativar autoplay.

## 7. FX Dinâmicos (\`fxEffects\`)
- Diálogos, escolhas e hotspots aceitam \`fxEffects\` para alterar clima (\`weatherEffect\`), iluminação (\`lighting\`, \`lightingColor\`, \`lightingOpacity\`) e camadas customizadas (\`layerOps[]\`: \`show|hide|toggle|set_opacity\`) sem duplicar cenas.
- \`persistence\`: \`"dialogue"\` (reverte na próxima fala), \`"scene"\` (limpa ao trocar de cena, padrão) ou \`"global"\` (persiste entre cenas).
- \`durationMs\`: duração temporária opcional em milissegundos antes de reverter ao estado base da cena.
- \`resetFx: true\`: restaura imediatamente os efeitos para o padrão da cena.

## 8. Finais Condicionais (\`VNEnding\`)
- Tipos suportados: \`good\`, \`bad\`, \`true\`, \`neutral\`, \`secret\`.
- Ordem de resolução determinística (\`resolveEndingForScene\`):
  1. Se a cena informa \`endingId\` válido, abre diretamente esse final.
  2. Caso contrário, seleciona o primeiro final em \`endings[]\` que possua \`requiredConditions\` com todas as condições satisfeitas.
  3. Se nenhum atender, utiliza \`endings[0]\` como fallback seguro.

## 9. Limites Explícitos da Engine
- **Eventos aleatórios** e **temporizadores de escolha** não fazem parte do runtime determinístico atual (\`capabilities.json\` informa \`false\`). Toda ramificação deve usar condições explícitas em variáveis ou itens.
- \`VNVariable.min\` / \`max\` são visuais (UI-only) e \`VNInventoryItem.quantity\` é reservado sem contagem múltipla no inventário.
- URLs externas (\`http://\`, \`https://\`) exigem rede no player final; prefira mídias locais para builds 100% offline.
`;
}

function generateAssetGuideMarkdown(): string {
  return `# VN Studio — Guia de Especificações Audiovisuais

Este documento padroniza os formatos, dimensões recomendadas, portabilidade na exportação e IDs estáveis de mídia para projetos 100% offline.

## 1. Diretórios e Categorias no Banco de Mídias
- **Personagens (\`src/images/characters/\`)**:
  - Formato recomendado: **PNG com fundo transparente (canal Alpha)** ou WebP transparente.
  - Proporção recomendada: retrato vertical \`3:4\` ou \`2:3\` (ex.: \`768x1024\` ou \`900x1200\`).
  - **Expressões suportadas**: \`neutral\`, \`happy\`, \`serious\`, \`shocked\`, \`sad\`, \`blush\`. Na exportação HTML5 e ZIP, todas as expressões cadastradas no Banco de Mídias são materializadas junto ao avatar do personagem.
  - IDs padrão integrados: ${PRESET_CHARACTERS.map((c) => `\`${c.id}\``).join(', ')}.
- **Cenários (\`src/images/environments/\`)**:
  - Formato recomendado: **JPG, PNG ou WebP** em proporção **16:9** (ex.: \`1280x720\` ou \`1920x1080\`).
  - Também aceita vídeos MP4/WebM e GIFs animados quando \`backgroundType\` for \`"video"\` ou \`"gif"\`.
  - IDs padrão integrados: ${PRESET_BACKGROUNDS.map((b) => `\`${b.id}\``).join(', ')}.
- **Camadas Alpha & Efeitos (\`VNStageLayer\`)**:
  - Suporte a PNG/GIF/WebM transparente com \`blendMode\` (\`normal\`, \`screen\`, \`overlay\`, \`multiply\`, \`soft-light\`) e \`opacity\` (\`0..1\`).
  - Partículas procedurais nativas: \`rain\`, \`snow\`, \`fog\`, \`embers\`, \`vignette\`.
- **Áudio Offline & Customizado**:
  - Temas BGM sintetizados nativos (Web Audio API): ${BGM_THEMES.map((t) => `\`${t.id}\``).join(', ')}.
  - SFX sintetizados nativos: \`click\`, \`choice\`, \`dramatic\`, \`chime\`, \`warning\`, \`page_turn\`, \`typewriter\`, \`gate_creak\`, \`door_creak\`, \`thunder\`, \`footsteps\`.
  - Mídias customizadas podem usar URLs locais (\`/assets/...\`), Base64 Data URLs ou URLs diretas MP3/OGG/WAV.

## 2. Abertura de Estúdio (\`titleScreen.studioIntro\`)
- \`videoUrl\`: caminho padrão \`${DEFAULT_STUDIO_INTRO_VIDEO}\` (MP4 H.264/AAC recomendado em \`1280x720\`).
- Em caso de falha de carregamento ou codec, o player executa automaticamente a tela vetorial de contingência pelo tempo definido em \`fallbackDuration\` (ms).

## 3. Portabilidade na Distribuição (HTML Único vs Pacote ZIP)
- **HTML5 Único (\`single-html\`)**: todas as imagens locais relativas (\`/src/...\`, \`/assets/...\`), sprites de expressões, custom SFX e vídeos de entrada acessíveis são convertidos automaticamente em Data URIs base64 embutidas. Vídeos muito grandes podem gerar arquivo HTML pesado ou requerer pacote ZIP.
- **Pacotes ZIP (PC Local, Itch.io, YouTube Playables, Steam)**: todos os assets locais são copiados para a subpasta \`assets/\` do ZIP com reescrita automática de caminhos para funcionamento offline mesmo via \`file://\` ou servidores locais.
- **Auditoria Pré-Exportação**: antes de gerar o pacote, o exportador sinaliza URLs externas (\`http://\` / \`https://\`), referências ausentes e recursos que não puderem ser materializados offline.

## 4. Auto-Mockups & Manifesto de Assets
- Caso uma referência de imagem esteja ausente ou quebrada no projeto, o **Asset Manager** gera automaticamente um mockup vetorial SVG Data URI offline identificando categoria, nome e ID do recurso.
- Use **Exportar Manifesto (.json)** no Asset Manager para obter o inventário completo com \`id\`, \`category\`, \`description\`, \`specs\`, \`status\` e \`usages\`.
`;
}

function buildMechanicExamples(): Record<
  | 'complete-project'
  | 'investigation-pac'
  | 'relationships-affinity'
  | 'inventory-crafting'
  | 'conditional-branching'
  | 'conditional-endings'
  | 'nvl-literary-mode'
  | 'expanded-mechanics',
  VNProject
> {
  const base = generateProjectTemplate();

  // 1. Investigation & PAC Example
  const investigationPac: VNProject = {
    ...base,
    id: 'ex_investigation_pac',
    title: 'Exemplo: Investigação Point & Click',
    description: 'Demonstra coleta de pistas em hotspots e inspeção de cena.',
    initialSceneId: 'cena_escritorio',
    variables: [
      {
        id: 'var_pistas',
        key: 'pistas',
        name: 'Pistas Encontradas',
        initialValue: 0,
        min: 0,
        max: 5,
        visibleToPlayer: true,
        showInFooter: true,
        category: 'stat',
      },
    ],
    items: [
      {
        id: 'item_carta_cifrada',
        name: 'Carta Cifrada',
        description: 'Envelope encontrado na escrivaninha.',
        icon: 'FileText',
        category: 'clue',
      },
    ],
    scenes: [
      {
        id: 'cena_escritorio',
        title: 'Escritório (Point & Click)',
        mode: 'point_and_click',
        background: ASSET_MANSION,
        bgmTheme: 'theme_mystery',
        charactersOnStage: [
          {
            id: 'st_arthur',
            characterId: 'detective',
            name: 'Arthur',
            characterImage: ASSET_DETECTIVE,
            position: 'left',
            expression: 'serious',
          },
        ],
        hotspots: [
          {
            id: 'hs_mesa',
            title: 'Gaveta da Escrivaninha',
            x: 42,
            y: 66,
            radius: 36,
            actionType: 'collect_item',
            itemRewardId: 'item_carta_cifrada',
            consumedOnce: true,
            speaker: 'Arthur',
            customDialogueText: 'Encontrei uma carta cifrada escondida no fundo falso!',
            variableEffects: { pistas: 1 },
            sfx: 'chime',
          },
          {
            id: 'hs_porta',
            title: 'Porta do Cofre',
            x: 78,
            y: 48,
            radius: 38,
            actionType: 'change_scene',
            requiredItemId: 'item_carta_cifrada',
            requiredItemFailedMessage: 'Você precisa de uma pista sobre a senha antes de abrir.',
            targetSceneId: 'cena_conclusao_pac',
            speaker: 'Arthur',
            customDialogueText: 'Com o código da carta, a porta destrava!',
            sfx: 'door_creak',
          },
        ],
        dialogues: [
          {
            id: 'd_pac_1',
            speaker: 'Arthur',
            text: 'Examine os pontos de interesse do escritório para destravar o cofre.',
            characterId: 'detective',
            characterImage: ASSET_DETECTIVE,
          },
        ],
        choices: [],
      },
      {
        id: 'cena_conclusao_pac',
        title: 'Caso Resolvido',
        mode: 'novel',
        background: ASSET_MANSION,
        bgmTheme: 'theme_peaceful',
        dialogues: [
          {
            id: 'd_pac_2',
            speaker: 'Arthur',
            text: 'Investigação concluída com {pistas} pista(s) registrada(s)!',
          },
        ],
        choices: [],
        isEnding: true,
        endingId: 'end_pac_ok',
      },
    ],
    endings: [
      {
        id: 'end_pac_ok',
        title: 'Mistério Decifrado',
        type: 'good',
        description: 'Todas as pistas foram coletadas no modo Point & Click.',
      },
    ],
  };

  // 2. Relationships & Affinity Example
  const relationshipsAffinity: VNProject = {
    ...base,
    id: 'ex_relationships_affinity',
    title: 'Exemplo: Sistema de Relacionamentos',
    description: 'Demonstra pontos de afinidade e troca automática de expressões.',
    initialSceneId: 'cena_encontro',
    variables: [
      {
        id: 'var_afinidade',
        key: 'afinidade',
        name: 'Afinidade com Helena',
        initialValue: 1,
        min: 0,
        max: 10,
        visibleToPlayer: true,
        showInFooter: true,
        category: 'affinity',
        color: '#f43f5e',
      },
    ],
    scenes: [
      {
        id: 'cena_encontro',
        title: 'Encontro no Café',
        background: ASSET_CAFE,
        bgmTheme: 'theme_cafe',
        charactersOnStage: [
          {
            id: 'st_helena',
            characterId: 'helena',
            name: 'Helena',
            characterImage: ASSET_HELENA,
            position: 'center',
            expression: 'neutral',
          },
        ],
        dialogues: [
          {
            id: 'd_rel_1',
            speaker: 'Helena',
            text: 'Que surpresa boa encontrar você por aqui! Como tem passado?',
            characterId: 'helena',
            characterImage: ASSET_HELENA,
            expression: 'happy',
          },
        ],
        choices: [
          {
            id: 'c_rel_bom',
            text: 'Melhor agora com a sua companhia!',
            targetSceneId: 'cena_resposta',
            variableEffects: { afinidade: 3 },
          },
          {
            id: 'c_rel_neutro',
            text: 'Apenas resolvendo algumas pendências.',
            targetSceneId: 'cena_resposta',
            variableEffects: { afinidade: 0 },
          },
        ],
      },
      {
        id: 'cena_resposta',
        title: 'Reação',
        background: ASSET_CAFE,
        bgmTheme: 'theme_peaceful',
        dialogues: [
          {
            id: 'd_rel_2',
            speaker: 'Helena',
            text: 'Adoro conversar com você quando está tão aberto!',
            characterId: 'helena',
            characterImage: ASSET_HELENA,
            expression: 'blush',
            condition: { variableKey: 'afinidade', operator: '>=', value: 4 },
          },
          {
            id: 'd_rel_3',
            speaker: 'Narrador',
            text: 'Vocês concluem o encontro com afinidade = {afinidade}.',
          },
        ],
        choices: [],
        isEnding: true,
        endingId: 'end_rel',
      },
    ],
    endings: [
      {
        id: 'end_rel',
        title: 'Laço Construído',
        type: 'good',
        description: 'Diálogos reagem ao nível de afinidade.',
        requiredConditions: [{ variableKey: 'afinidade', operator: '>=', value: 1 }],
      },
    ],
  };

  // 3. Inventory & Crafting Example
  const inventoryCrafting: VNProject = {
    ...base,
    id: 'ex_inventory_crafting',
    title: 'Exemplo: Inventário e Fusão de Itens',
    description: 'Demonstra entrega de ingredientes, receita de fusão e uso de item resultante.',
    initialSceneId: 'cena_oficina',
    items: [
      {
        id: 'item_lanterna_sem_pilha',
        name: 'Lanterna Descarregada',
        description: 'Precisa de energia para acender.',
        icon: 'Flashlight',
        category: 'tool',
      },
      {
        id: 'item_bateria',
        name: 'Bateria Carregada',
        description: 'Célula de energia portátil.',
        icon: 'Zap',
        category: 'tool',
      },
      {
        id: 'item_lanterna_ativa',
        name: 'Lanterna Funcional',
        description: 'Ilumina passagens escuras.',
        icon: 'Sparkles',
        category: 'tool',
        usable: true,
        useMessage: 'Você testa o feixe de luz forte da lanterna.',
      },
    ],
    itemRecipes: [
      {
        id: 'rec_lanterna',
        itemAId: 'item_lanterna_sem_pilha',
        itemBId: 'item_bateria',
        resultItemId: 'item_lanterna_ativa',
        message: 'Você encaixou a bateria na lanterna!',
        consumeIngredients: true,
        sfx: 'sparkle',
      },
    ],
    scenes: [
      {
        id: 'cena_oficina',
        title: 'Bancada da Oficina',
        background: ASSET_MANSION,
        bgmTheme: 'theme_mystery',
        dialogues: [
          {
            id: 'd_inv_1',
            speaker: 'Narrador',
            text: 'Combine a Lanterna Descarregada com a Bateria no inventário.',
          },
        ],
        choices: [
          {
            id: 'c_inv_pegar',
            text: 'Pegar lanterna e bateria da bancada',
            targetSceneId: 'cena_corredor_escuro',
            itemRewards: ['item_lanterna_sem_pilha', 'item_bateria'],
          },
        ],
      },
      {
        id: 'cena_corredor_escuro',
        title: 'Corredor Escuro',
        background: ASSET_MANSION,
        bgmTheme: 'theme_dramatic',
        dialogues: [
          {
            id: 'd_inv_2',
            speaker: 'Narrador',
            text: 'O corredor está escuro demais sem iluminação.',
          },
        ],
        choices: [
          {
            id: 'c_inv_atravessar',
            text: 'Iluminar o caminho com a Lanterna Funcional',
            targetSceneId: 'cena_saida',
            requiredItemId: 'item_lanterna_ativa',
            requiredItemFailedMessage: 'Funda Lanterna + Bateria no inventário primeiro!',
            showWhenLocked: true,
          },
          {
            id: 'c_inv_recuar',
            text: 'Tatear às cegas pelo muro lateral',
            targetSceneId: 'cena_saida',
          },
        ],
      },
      {
        id: 'cena_saida',
        title: 'Saída Segura',
        background: ASSET_MANSION,
        bgmTheme: 'theme_peaceful',
        dialogues: [{ id: 'd_inv_3', speaker: 'Narrador', text: 'Você atravessou o corredor!' }],
        choices: [],
        isEnding: true,
        endingId: 'end_inv',
      },
    ],
    endings: [
      {
        id: 'end_inv',
        title: 'Oficina Superada',
        type: 'good',
        description: 'Fusão e travas de inventário testadas.',
      },
    ],
  };

  // 4. Conditional Branching Example
  const conditionalBranching: VNProject = {
    ...base,
    id: 'ex_conditional_branching',
    title: 'Exemplo: Escolhas e Condições Compostas',
    description: 'Demonstra lógica AND (all) e OR (any) em escolhas e falas condicionais.',
    initialSceneId: 'cena_teste_condicao',
    variables: [
      {
        id: 'v_forca',
        key: 'forca',
        name: 'Força',
        initialValue: 2,
        min: 0,
        max: 10,
        visibleToPlayer: true,
      },
      {
        id: 'v_labia',
        key: 'labia',
        name: 'Lábia',
        initialValue: 1,
        min: 0,
        max: 10,
        visibleToPlayer: true,
      },
    ],
    scenes: [
      {
        id: 'cena_teste_condicao',
        title: 'Portão Guardado',
        background: ASSET_MANSION,
        bgmTheme: 'theme_dramatic',
        dialogues: [
          {
            id: 'd_cb_1',
            speaker: 'Guarda',
            text: 'Ninguém passa sem autorização ou argumentos convincentes.',
          },
        ],
        choices: [
          {
            id: 'c_cb_all',
            text: '[Requer Força >= 2 E Lábia >= 1] Persuadir com autoridade',
            targetSceneId: 'cena_desfecho_cb',
            conditionLogic: 'all',
            conditions: [
              { variableKey: 'forca', operator: '>=', value: 2 },
              { variableKey: 'labia', operator: '>=', value: 1 },
            ],
          },
          {
            id: 'c_cb_any',
            text: '[Requer Força >= 5 OU Lábia >= 5] Intimidar imediatamente',
            targetSceneId: 'cena_desfecho_cb',
            conditionLogic: 'any',
            conditions: [
              { variableKey: 'forca', operator: '>=', value: 5 },
              { variableKey: 'labia', operator: '>=', value: 5 },
            ],
          },
        ],
      },
      {
        id: 'cena_desfecho_cb',
        title: 'Portão Aberto',
        background: ASSET_MANSION,
        bgmTheme: 'theme_peaceful',
        dialogues: [{ id: 'd_cb_2', speaker: 'Narrador', text: 'A condição foi satisfeita!' }],
        choices: [],
        isEnding: true,
        endingId: 'end_cb',
      },
    ],
    endings: [
      {
        id: 'end_cb',
        title: 'Passagem Liberada',
        type: 'good',
        description: 'Demonstração de condições compostas.',
      },
    ],
  };

  // 5. Conditional Endings Example
  const conditionalEndings: VNProject = {
    ...base,
    id: 'ex_conditional_endings',
    title: 'Exemplo: Finais Condicionais Automáticos',
    description: 'Cena final sem endingId fixo seleciona o desfecho por requiredConditions.',
    initialSceneId: 'cena_decisao',
    variables: [
      {
        id: 'v_karma',
        key: 'karma',
        name: 'Karma',
        initialValue: 0,
        min: -10,
        max: 10,
        visibleToPlayer: true,
      },
    ],
    scenes: [
      {
        id: 'cena_decisao',
        title: 'Julgamento',
        background: ASSET_MANSION,
        bgmTheme: 'theme_mystery',
        dialogues: [{ id: 'd_ce_1', speaker: 'Narrador', text: 'Escolha sua postura moral.' }],
        choices: [
          {
            id: 'c_ce_luz',
            text: 'Ajudar os inocentes',
            targetSceneId: 'cena_epilogo_dinamico',
            variableEffects: { karma: 5 },
          },
          {
            id: 'c_ce_sombra',
            text: 'Buscar apenas poder pessoal',
            targetSceneId: 'cena_epilogo_dinamico',
            variableEffects: { karma: -5 },
          },
        ],
      },
      {
        id: 'cena_epilogo_dinamico',
        title: 'Epílogo Dinâmico',
        background: ASSET_MANSION,
        bgmTheme: 'theme_peaceful',
        dialogues: [{ id: 'd_ce_2', speaker: 'Narrador', text: 'Seu karma final foi {karma}.' }],
        choices: [],
        isEnding: true,
      },
    ],
    endings: [
      {
        id: 'end_karma_bom',
        title: 'Guardião da Luz',
        type: 'true',
        description: 'Alcançado com Karma positivo.',
        requiredConditions: [{ variableKey: 'karma', operator: '>=', value: 3 }],
      },
      {
        id: 'end_karma_ruim',
        title: 'Senhor das Sombras',
        type: 'bad',
        description: 'Alcançado com Karma negativo.',
        requiredConditions: [{ variableKey: 'karma', operator: '<=', value: -3 }],
      },
    ],
  };

  // 6. NVL Literary Mode Example
  const nvlLiteraryMode: VNProject = {
    ...base,
    id: 'ex_nvl_literary',
    title: 'Exemplo: Modo Literário NVL & CG Colecionável',
    description: 'Exibe leitura contínua estilo romance em tela cheia e desbloqueia CG.',
    initialSceneId: 'cena_nvl',
    scenes: [
      {
        id: 'cena_nvl',
        title: 'Diário de Bordo (NVL)',
        mode: 'novel',
        dialogueMode: 'nvl',
        isCollectibleCG: true,
        cgTitle: 'Noite sobre a Mansão',
        transition: 'dissolve',
        background: ASSET_MANSION,
        bgmTheme: 'theme_peaceful',
        weatherEffect: 'rain',
        dialogues: [
          {
            id: 'd_nvl_1',
            speaker: 'Narrador',
            text: 'No modo NVL, cada parágrafo se acumula no pergaminho translúcido sobre o cenário.',
            sfx: 'page_turn',
          },
          {
            id: 'd_nvl_2',
            speaker: 'Arthur',
            text: 'E marcar isCollectibleCG desbloqueia automaticamente esta cena na Galeria de Arte.',
          },
        ],
        choices: [],
        isEnding: true,
        endingId: 'end_nvl',
      },
    ],
    endings: [
      {
        id: 'end_nvl',
        title: 'Capítulo Encerrado',
        type: 'neutral',
        description: 'Demonstração do modo NVL.',
      },
    ],
  };

  // 7. Expanded Mechanics Example (Conditional Hotspots, Revisitation, Selective Crafting, PAC States, Dynamic FX)
  const expandedMechanics: VNProject = {
    ...base,
    id: 'ex_expanded_mechanics',
    title: 'Exemplo: Mecânicas Expandidas (Hotspots, Crafting, PAC, FX)',
    description: 'Demonstra condições compostas ALL/ANY, revisitação dinâmica, ciclo de vida, crafting seletivo, estados PAC e FX dinâmicos.',
    initialSceneId: 'cena_salao',
    variables: [
      {
        id: 'var_alerta',
        key: 'alerta',
        name: 'Nível de Alerta',
        initialValue: 0,
        min: 0,
        max: 5,
        visibleToPlayer: true,
        showInFooter: true,
        category: 'stat',
      },
    ],
    items: [
      {
        id: 'item_gazua',
        name: 'Gazua de Aço',
        description: 'Ferramenta permanente que não quebra ao combinar.',
        icon: 'Wrench',
        category: 'tool',
        lifecycle: 'permanent',
      },
      {
        id: 'item_oleo',
        name: 'Frasco de Óleo',
        description: 'Material descartável usado para lubrificar fechaduras.',
        icon: 'Droplet',
        category: 'consumable',
        lifecycle: 'disposable',
        usable: true,
        consumeOnUse: true,
        variableEffectsOnUse: { alerta: -1 },
      },
      {
        id: 'item_chave_mestra',
        name: 'Chave Lubrificada',
        description: 'Destranca o portão secreto silenciosamente.',
        icon: 'Key',
        category: 'key',
        lifecycle: 'disposable',
      },
    ],
    itemRecipes: [
      {
        id: 'rec_gazua_oleo',
        itemAId: 'item_gazua',
        itemBId: 'item_oleo',
        resultItemId: 'item_chave_mestra',
        consumeItemA: false,
        consumeItemB: true,
        consumeIngredients: false,
        message: 'A gazua (permanente) foi lubrificada com o óleo (consumido)!',
      },
    ],
    scenes: [
      {
        id: 'cena_salao',
        title: 'Salão Central (PAC)',
        mode: 'point_and_click',
        background: ASSET_MANSION,
        bgmTheme: 'theme_mystery',
        lighting: 'warm',
        pacStates: {
          introMessage: 'O salão aguarda em silêncio. Procure a bancada e o portão.',
          pendingHint: 'Ainda há pontos para investigar neste salão.',
          completedMessage: 'Todas as pistas do salão foram recolhidas.',
          repeatIntroOnRevisit: false,
          hideGenericPrompts: true,
        },
        hotspots: [
          {
            id: 'hs_bancada',
            title: 'Pegar Kit da Bancada',
            x: 32,
            y: 62,
            radius: 36,
            actionType: 'collect_item',
            itemRewardId: 'item_gazua',
            consumedOnce: true,
            variableEffects: { alerta: 1 },
            fxEffects: {
              lighting: 'cold',
              weatherEffect: 'fog',
              persistence: 'scene',
            },
          },
          {
            id: 'hs_portao',
            title: 'Portão Lateral',
            x: 74,
            y: 48,
            radius: 38,
            actionType: 'change_scene',
            targetSceneId: 'cena_galeria_normal',
            conditionLogic: 'any',
            conditions: [{ variableKey: 'alerta', operator: '>=', value: 1 }],
            requiredHotspotIds: ['hs_bancada'],
            showWhenLocked: true,
            conditionFailedMessage: 'Investigue a bancada antes de abrir o portão.',
            conditionalTargets: [
              {
                id: 'ct_chave',
                label: 'Se possuir Chave Lubrificada',
                targetSceneId: 'cena_galeria_secreta',
                requiredItemId: 'item_chave_mestra',
              },
            ],
          },
        ],
        dialogues: [
          {
            id: 'd_exp_intro',
            speaker: 'Arthur',
            text: 'Melhor agir com cautela neste salão.',
            role: 'intro',
            once: true,
            fxEffects: {
              lighting: 'dark',
              persistence: 'dialogue',
            },
          },
        ],
        choices: [],
      },
      {
        id: 'cena_galeria_normal',
        title: 'Galeria Iluminada',
        mode: 'novel',
        background: ASSET_CAFE,
        lighting: 'sunset',
        dialogues: [
          { id: 'd_gn_1', speaker: 'Arthur', text: 'Acessei a galeria pela rota principal.' },
        ],
        choices: [],
        isEnding: true,
        endingId: 'end_exp_normal',
      },
      {
        id: 'cena_galeria_secreta',
        title: 'Galeria Secreta',
        mode: 'novel',
        background: ASSET_MANSION,
        lighting: 'emerald',
        dialogues: [
          { id: 'd_gs_1', speaker: 'Arthur', text: 'A chave lubrificada abriu a passagem secreta!' },
        ],
        choices: [],
        isEnding: true,
        endingId: 'end_exp_secreta',
      },
    ],
    endings: [
      {
        id: 'end_exp_normal',
        title: 'Acesso Principal',
        type: 'neutral',
        description: 'Você passou pelo portão sem a chave especial.',
      },
      {
        id: 'end_exp_secreta',
        title: 'Passagem Silenciosa',
        type: 'secret',
        description: 'Você combinou itens preservando a ferramenta permanente.',
      },
    ],
  };

  return {
    'complete-project': SAMPLE_PROJECT_VESPER,
    'investigation-pac': investigationPac,
    'relationships-affinity': relationshipsAffinity,
    'inventory-crafting': inventoryCrafting,
    'conditional-branching': conditionalBranching,
    'conditional-endings': conditionalEndings,
    'nvl-literary-mode': nvlLiteraryMode,
    'expanded-mechanics': expandedMechanics,
  };
}

/**
 * Generates all Story SDK files in memory cleanly (100% deterministic & testable).
 */
export function buildStorySdkFiles(): StorySdkFiles {
  const examples = buildMechanicExamples();
  return {
    'project.schema.json': JSON.stringify(generateProjectJsonSchema(), null, 2),
    'capabilities.json': JSON.stringify(generateCapabilitiesManifest(), null, 2),
    'project.template.json': JSON.stringify(generateProjectTemplate(), null, 2),
    'mechanics-reference.md': generateMechanicsReferenceMarkdown(),
    'asset-guide.md': generateAssetGuideMarkdown(),
    'examples/complete-project.example.json': JSON.stringify(examples['complete-project'], null, 2),
    'examples/investigation-pac.example.json': JSON.stringify(examples['investigation-pac'], null, 2),
    'examples/relationships-affinity.example.json': JSON.stringify(examples['relationships-affinity'], null, 2),
    'examples/inventory-crafting.example.json': JSON.stringify(examples['inventory-crafting'], null, 2),
    'examples/conditional-branching.example.json': JSON.stringify(examples['conditional-branching'], null, 2),
    'examples/conditional-endings.example.json': JSON.stringify(examples['conditional-endings'], null, 2),
    'examples/nvl-literary-mode.example.json': JSON.stringify(examples['nvl-literary-mode'], null, 2),
    'examples/expanded-mechanics.example.json': JSON.stringify(examples['expanded-mechanics'], null, 2),
  };
}

/**
 * Builds the Story SDK ZIP archive as a Blob.
 */
export async function generateStorySdkZipBlob(activeProject?: VNProject): Promise<Blob> {
  const zip = new JSZip();
  const files = buildStorySdkFiles();

  (Object.keys(files) as Array<keyof StorySdkFiles>).forEach((path) => {
    zip.file(path, files[path]);
  });

  if (activeProject) {
    zip.file(
      `examples/active-project-${sanitizeProjectSlug(activeProject.title)}.json`,
      JSON.stringify(activeProject, null, 2)
    );
  }

  return await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

/**
 * Triggers browser download of the Story SDK ZIP package.
 */
export async function downloadStorySdkZip(activeProject?: VNProject): Promise<void> {
  const blob = await generateStorySdkZipBlob(activeProject);
  triggerFileDownload(blob, `vn_studio_story_sdk_v${ENGINE_VERSION}.zip`);
}
