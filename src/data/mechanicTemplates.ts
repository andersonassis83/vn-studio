/**
 * VN Studio - Reusable Mechanics Templates Catalog
 * Presets strictly grounded in supported engine mechanics.
 */

import { VNEnding, VNInventoryItem, VNItemRecipe, VNScene, VNVariable } from '../types/vn';
import { ASSET_CAFE, ASSET_DETECTIVE, ASSET_HELENA, ASSET_MANSION } from '../utils/fallbackRegistry';
import { ITEM_ARTWORKS } from '../utils/itemArtwork';

export type MechanicTemplateCategory =
  | 'investigation'
  | 'relationship'
  | 'inventory'
  | 'exploration'
  | 'enigma'
  | 'endings';

export interface MechanicTemplate {
  id: string;
  name: string;
  category: MechanicTemplateCategory;
  description: string;
  engineSupported: true;
  author: string;
  version: string;
  isBuiltIn?: boolean;
  variables: VNVariable[];
  items: VNInventoryItem[];
  itemRecipes: VNItemRecipe[];
  scenes: VNScene[];
  endings: VNEnding[];
}

export const BUILT_IN_MECHANIC_TEMPLATES: MechanicTemplate[] = [
  {
    id: 'tpl_investigation_pac',
    name: 'Investigação Point & Click com Pistas',
    category: 'investigation',
    description:
      'Cena interativa PAC com 2 hotspots (coleta de pista + porta trancada por item) e incremento de variável de dedução.',
    engineSupported: true,
    author: 'VN Studio',
    version: '1.0.0',
    isBuiltIn: true,
    variables: [
      {
        id: 'var_tpl_pistas',
        key: 'pistas_encontradas',
        name: 'Pistas Encontradas',
        initialValue: 0,
        min: 0,
        max: 10,
        visibleToPlayer: true,
        showInFooter: true,
        icon: 'Search',
        category: 'stat',
        color: '#38bdf8',
      },
    ],
    items: [
      {
        id: 'tpl_chave_cofre',
        name: 'Chave do Arquivo',
        description: 'Chave metálica escondida durante a inspeção do cenário.',
        icon: 'Key',
        imageUrl: ITEM_ARTWORKS.find((a) => a.id === 'art_key_bronze')?.svg,
        category: 'key',
        usable: true,
        useMessage: 'Uma chave antiga marcada com o número da sala de arquivos.',
      },
    ],
    itemRecipes: [],
    scenes: [
      {
        id: 'tpl_cena_investigacao',
        title: 'Sala de Investigação (PAC)',
        mode: 'point_and_click',
        dialogueMode: 'adv',
        transition: 'fade',
        background: ASSET_MANSION,
        bgmTheme: 'theme_mystery',
        weatherEffect: 'fog',
        charactersOnStage: [
          {
            id: 'st_detective',
            characterId: 'detective',
            name: 'Arthur',
            characterImage: ASSET_DETECTIVE,
            position: 'left',
            expression: 'serious',
          },
        ],
        hotspots: [
          {
            id: 'tpl_hs_chave',
            title: 'Gaveta Entreaberta',
            x: 32,
            y: 65,
            radius: 36,
            actionType: 'collect_item',
            itemRewardId: 'tpl_chave_cofre',
            consumedOnce: true,
            speaker: 'Arthur',
            customDialogueText: 'Encontrei uma chave escondida atrás dos documentos!',
            variableEffects: { pistas_encontradas: 1 },
            sfx: 'chime',
            hintIcon: 'Search',
          },
          {
            id: 'tpl_hs_porta',
            title: 'Arquivo Trancado',
            x: 78,
            y: 45,
            radius: 38,
            actionType: 'change_scene',
            requiredItemId: 'tpl_chave_cofre',
            requiredItemFailedMessage: 'A porta está trancada. Vasculhe a sala primeiro.',
            targetSceneId: 'tpl_cena_descoberta',
            speaker: 'Arthur',
            customDialogueText: 'A chave encaixou perfeitamente! Vamos entrar.',
            sfx: 'door_creak',
            hintIcon: 'Key',
          },
        ],
        dialogues: [
          {
            id: 'tpl_d_inv_1',
            speaker: 'Arthur',
            text: 'Preciso examinar esta sala com atenção para encontrar o acesso ao arquivo.',
            characterId: 'detective',
            characterImage: ASSET_DETECTIVE,
            expression: 'serious',
          },
        ],
        choices: [],
        canvasPosition: { x: 100, y: 120 },
      },
      {
        id: 'tpl_cena_descoberta',
        title: 'Arquivo Secreto',
        mode: 'novel',
        dialogueMode: 'adv',
        transition: 'dissolve',
        background: ASSET_MANSION,
        bgmTheme: 'theme_dramatic',
        dialogues: [
          {
            id: 'tpl_d_inv_2',
            speaker: 'Arthur',
            text: 'Os documentos provam toda a teoria! Total de pistas: {pistas_encontradas}.',
            sfx: 'chime',
          },
        ],
        choices: [],
        canvasPosition: { x: 480, y: 120 },
      },
    ],
    endings: [],
  },
  {
    id: 'tpl_relationship_affinity',
    name: 'Sistema de Relacionamento & Afinidade',
    category: 'relationship',
    description:
      'Estrutura completa de conversa com ganho de afinidade, troca dinâmica de expressões e reação condicional.',
    engineSupported: true,
    author: 'VN Studio',
    version: '1.0.0',
    isBuiltIn: true,
    variables: [
      {
        id: 'var_tpl_afinidade',
        key: 'afinidade_personagem',
        name: 'Afinidade',
        initialValue: 1,
        min: 0,
        max: 10,
        visibleToPlayer: true,
        showInFooter: true,
        icon: 'Heart',
        category: 'affinity',
        color: '#f43f5e',
      },
    ],
    items: [],
    itemRecipes: [],
    scenes: [
      {
        id: 'tpl_cena_encontro',
        title: 'Conversa de Afinidade',
        mode: 'novel',
        dialogueMode: 'adv',
        transition: 'fade',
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
            id: 'tpl_d_rel_1',
            speaker: 'Helena',
            text: 'Que bom que você veio conversar comigo hoje!',
            characterId: 'helena',
            characterImage: ASSET_HELENA,
            expression: 'happy',
            sfx: 'chime',
          },
        ],
        choices: [
          {
            id: 'tpl_c_rel_empatico',
            text: 'Eu sempre arranjo tempo para conversar com você.',
            targetSceneId: 'tpl_cena_reacao',
            variableEffects: { afinidade_personagem: 3 },
            previewEffectText: '+3 Afinidade',
          },
          {
            id: 'tpl_c_rel_formal',
            text: 'Vim apenas tratar do assunto combinado.',
            targetSceneId: 'tpl_cena_reacao',
            variableEffects: { afinidade_personagem: 0 },
            previewEffectText: 'Neutro',
          },
        ],
        canvasPosition: { x: 100, y: 120 },
      },
      {
        id: 'tpl_cena_reacao',
        title: 'Reação Afetiva',
        mode: 'novel',
        dialogueMode: 'adv',
        transition: 'fade',
        background: ASSET_CAFE,
        bgmTheme: 'theme_peaceful',
        dialogues: [
          {
            id: 'tpl_d_rel_high',
            speaker: 'Helena',
            text: 'Isso significa muito para mim... (Afinidade: {afinidade_personagem})',
            characterId: 'helena',
            characterImage: ASSET_HELENA,
            expression: 'blush',
            condition: { variableKey: 'afinidade_personagem', operator: '>=', value: 4 },
            sfx: 'chime',
          },
          {
            id: 'tpl_d_rel_base',
            speaker: 'Helena',
            text: 'Entendo. Vamos continuar nossa conversa então.',
            characterId: 'helena',
            characterImage: ASSET_HELENA,
            expression: 'neutral',
            condition: { variableKey: 'afinidade_personagem', operator: '<', value: 4 },
          },
        ],
        choices: [],
        canvasPosition: { x: 480, y: 120 },
      },
    ],
    endings: [],
  },
  {
    id: 'tpl_inventory_crafting',
    name: 'Inventário + Receita de Fusão',
    category: 'inventory',
    description:
      'Entrega dois itens base, define uma receita de combinação (Item A + Item B) e cria uma passagem destravada pelo item fundido.',
    engineSupported: true,
    author: 'VN Studio',
    version: '1.0.0',
    isBuiltIn: true,
    variables: [],
    items: [
      {
        id: 'tpl_item_pergaminho',
        name: 'Pergaminho Rasgado',
        description: 'Texto apagado que precisa de lente para leitura.',
        icon: 'BookOpen',
        imageUrl: ITEM_ARTWORKS.find((a) => a.id === 'art_diary_torn')?.svg,
        category: 'document',
      },
      {
        id: 'tpl_item_lente',
        name: 'Lente Reveladora',
        description: 'Amplia inscrições microscópicas.',
        icon: 'Search',
        imageUrl: ITEM_ARTWORKS.find((a) => a.id === 'art_lupa_investigacao')?.svg,
        category: 'tool',
      },
      {
        id: 'tpl_item_codigo',
        name: 'Código Secreto Revelado',
        description: 'Combinação obtida ao fundir Pergaminho + Lente.',
        icon: 'Sparkles',
        imageUrl: ITEM_ARTWORKS.find((a) => a.id === 'art_diario_decifrado')?.svg,
        category: 'clue',
        usable: true,
        useMessage: 'Você confere a sequência gravada no código revelado.',
      },
    ],
    itemRecipes: [
      {
        id: 'tpl_recipe_codigo',
        itemAId: 'tpl_item_pergaminho',
        itemBId: 'tpl_item_lente',
        resultItemId: 'tpl_item_codigo',
        message: 'Você revelou as marcas ocultas no pergaminho!',
        consumeIngredients: false,
        sfx: 'sparkle',
      },
    ],
    scenes: [
      {
        id: 'tpl_cena_coleta_itens',
        title: 'Mesa de Ferramentas',
        background: ASSET_MANSION,
        bgmTheme: 'theme_mystery',
        dialogues: [
          {
            id: 'tpl_d_craft_1',
            speaker: 'Narrador',
            text: 'Você apanha os dois objetos da mesa. Combine-os no inventário para revelar o código!',
          },
        ],
        choices: [
          {
            id: 'tpl_c_craft_pegar',
            text: 'Pegar Pergaminho e Lente e seguir até a tranca',
            targetSceneId: 'tpl_cena_tranca_craft',
            itemRewards: ['tpl_item_pergaminho', 'tpl_item_lente'],
          },
        ],
        canvasPosition: { x: 100, y: 120 },
      },
      {
        id: 'tpl_cena_tranca_craft',
        title: 'Cofre com Senha',
        background: ASSET_MANSION,
        bgmTheme: 'theme_mystery',
        dialogues: [
          {
            id: 'tpl_d_craft_2',
            speaker: 'Narrador',
            text: 'O cofre exige o código revelado pela fusão dos dois itens.',
          },
        ],
        choices: [
          {
            id: 'tpl_c_craft_abrir',
            text: 'Digitar código secreto [Requer Código Secreto Revelado]',
            targetSceneId: 'tpl_cena_cofre_aberto',
            requiredItemId: 'tpl_item_codigo',
            requiredItemFailedMessage: 'Funda o Pergaminho e a Lente no inventário antes!',
          },
        ],
        canvasPosition: { x: 480, y: 120 },
      },
      {
        id: 'tpl_cena_cofre_aberto',
        title: 'Cofre Aberto',
        background: ASSET_MANSION,
        bgmTheme: 'theme_peaceful',
        dialogues: [
          {
            id: 'tpl_d_craft_3',
            speaker: 'Narrador',
            text: 'O mecanismo gira suavemente e abre o compartimento secreto.',
            sfx: 'chime',
          },
        ],
        choices: [],
        canvasPosition: { x: 840, y: 120 },
      },
    ],
    endings: [],
  },
  {
    id: 'tpl_exploration_hub',
    name: 'Exploração Bidirecional (Hub Multi-Cenas)',
    category: 'exploration',
    description:
      'Hub central conectado a dois locais exploráveis com rota de retorno segura e pontuação única.',
    engineSupported: true,
    author: 'VN Studio',
    version: '1.0.0',
    isBuiltIn: true,
    variables: [
      {
        id: 'var_tpl_exploracao',
        key: 'conhecimento',
        name: 'Conhecimento',
        initialValue: 0,
        min: 0,
        max: 10,
        visibleToPlayer: true,
        showInFooter: true,
        icon: 'Brain',
        category: 'stat',
        color: '#a855f7',
      },
    ],
    items: [],
    itemRecipes: [],
    scenes: [
      {
        id: 'tpl_hub_central',
        title: 'Saguão Principal (Hub)',
        background: ASSET_MANSION,
        bgmTheme: 'theme_mystery',
        dialogues: [
          {
            id: 'tpl_d_hub_1',
            speaker: 'Narrador',
            text: 'Você está no saguão central. Escolha qual ala visitar.',
          },
        ],
        choices: [
          {
            id: 'tpl_c_hub_norte',
            text: 'Visitar Ala Norte',
            targetSceneId: 'tpl_ala_norte',
            variableEffects: { conhecimento: 1 },
          },
          {
            id: 'tpl_c_hub_sul',
            text: 'Seguir para a saída ao Sul',
            targetSceneId: 'tpl_saida_sul',
          },
        ],
        canvasPosition: { x: 100, y: 140 },
      },
      {
        id: 'tpl_ala_norte',
        title: 'Ala Norte',
        background: 'library',
        bgmTheme: 'theme_peaceful',
        dialogues: [
          {
            id: 'tpl_d_hub_norte',
            speaker: 'Narrador',
            text: 'Você observa mapas antigos (+1 Conhecimento). Pode voltar ao saguão quando quiser.',
          },
        ],
        choices: [
          {
            id: 'tpl_c_voltar_hub',
            text: 'Retornar ao Saguão Principal',
            targetSceneId: 'tpl_hub_central',
          },
        ],
        canvasPosition: { x: 460, y: 40 },
      },
      {
        id: 'tpl_saida_sul',
        title: 'Jardim Sul',
        background: ASSET_MANSION,
        bgmTheme: 'theme_adventure',
        dialogues: [
          {
            id: 'tpl_d_hub_sul',
            speaker: 'Narrador',
            text: 'Você deixou a ala principal com Conhecimento = {conhecimento}.',
          },
        ],
        choices: [],
        canvasPosition: { x: 460, y: 240 },
      },
    ],
    endings: [],
  },
  {
    id: 'tpl_enigma_multi_condition',
    name: 'Enigma com Condições Compostas (ALL / ANY)',
    category: 'enigma',
    description:
      'Desafio narrativo usando múltiplas regras combinadas (logic: all/any) e rota alternativa caso o jogador falhe.',
    engineSupported: true,
    author: 'VN Studio',
    version: '1.0.0',
    isBuiltIn: true,
    variables: [
      {
        id: 'var_tpl_logica',
        key: 'logica',
        name: 'Lógica',
        initialValue: 1,
        min: 0,
        max: 10,
        visibleToPlayer: true,
        showInFooter: true,
        icon: 'Brain',
        category: 'stat',
        color: '#38bdf8',
      },
      {
        id: 'var_tpl_coragem',
        key: 'ousadia',
        name: 'Ousadia',
        initialValue: 1,
        min: 0,
        max: 10,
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
        id: 'tpl_cena_preparacao',
        title: 'Antecâmara do Enigma',
        background: ASSET_MANSION,
        bgmTheme: 'theme_mystery',
        dialogues: [
          {
            id: 'tpl_d_enig_0',
            speaker: 'Narrador',
            text: 'Prepare suas capacidades antes de enfrentar a esfinge mecânica.',
          },
        ],
        choices: [
          {
            id: 'tpl_c_enig_estudar',
            text: 'Estudar os símbolos nas colunas (+2 Lógica, +1 Ousadia)',
            targetSceneId: 'tpl_cena_enigma',
            variableEffects: { logica: 2, ousadia: 1 },
          },
          {
            id: 'tpl_c_enig_direto',
            text: 'Avançar sem preparação',
            targetSceneId: 'tpl_cena_enigma',
          },
        ],
        canvasPosition: { x: 80, y: 120 },
      },
      {
        id: 'tpl_cena_enigma',
        title: 'O Enigma das Três Chaves',
        background: ASSET_MANSION,
        bgmTheme: 'theme_dramatic',
        dialogues: [
          {
            id: 'tpl_d_enig_1',
            speaker: 'Narrador',
            text: 'Um mecanismo exige precisão intelectual ou coragem extrema.',
          },
        ],
        choices: [
          {
            id: 'tpl_c_enig_solucao',
            text: 'Resolver combinação exata [Requer Lógica ≥ 3 E Ousadia ≥ 2]',
            targetSceneId: 'tpl_cena_enigma_ok',
            conditionLogic: 'all',
            conditions: [
              { variableKey: 'logica', operator: '>=', value: 3 },
              { variableKey: 'ousadia', operator: '>=', value: 2 },
            ],
            conditionFailedMessage: 'Você precisa de Lógica ≥ 3 E Ousadia ≥ 2.',
          },
          {
            id: 'tpl_c_enig_alternativa',
            text: 'Contornar o mecanismo pela passagem lateral',
            targetSceneId: 'tpl_cena_enigma_ok',
          },
        ],
        canvasPosition: { x: 450, y: 120 },
      },
      {
        id: 'tpl_cena_enigma_ok',
        title: 'Câmara Destrancada',
        background: ASSET_MANSION,
        bgmTheme: 'theme_peaceful',
        dialogues: [
          {
            id: 'tpl_d_enig_2',
            speaker: 'Narrador',
            text: 'Você superou o desafio com Lógica={logica} e Ousadia={ousadia}.',
            sfx: 'chime',
          },
        ],
        choices: [],
        canvasPosition: { x: 820, y: 120 },
      },
    ],
    endings: [],
  },
  {
    id: 'tpl_conditional_endings',
    name: 'Finais Condicionais Automáticos',
    category: 'endings',
    description:
      'Cena epílogo dinâmica (sem endingId fixo) combinada com múltiplos VNEndings avaliados por requiredConditions.',
    engineSupported: true,
    author: 'VN Studio',
    version: '1.0.0',
    isBuiltIn: true,
    variables: [
      {
        id: 'var_tpl_honra',
        key: 'honra',
        name: 'Honra',
        initialValue: 0,
        min: -10,
        max: 10,
        visibleToPlayer: true,
        showInFooter: true,
        icon: 'Award',
        category: 'karma',
        color: '#f59e0b',
      },
    ],
    items: [],
    itemRecipes: [],
    scenes: [
      {
        id: 'tpl_cena_julgamento',
        title: 'Escolha Moral',
        background: ASSET_MANSION,
        bgmTheme: 'theme_dramatic',
        dialogues: [
          {
            id: 'tpl_d_end_1',
            speaker: 'Narrador',
            text: 'Sua decisão final definirá automaticamente qual epílogo será exibido.',
          },
        ],
        choices: [
          {
            id: 'tpl_c_end_bom',
            text: 'Proteger os inocentes acima de tudo (+5 Honra)',
            targetSceneId: 'tpl_cena_epilogo_auto',
            variableEffects: { honra: 5 },
          },
          {
            id: 'tpl_c_end_ruim',
            text: 'Abandonar todos para salvar a si mesmo (-5 Honra)',
            targetSceneId: 'tpl_cena_epilogo_auto',
            variableEffects: { honra: -5 },
          },
        ],
        canvasPosition: { x: 100, y: 120 },
      },
      {
        id: 'tpl_cena_epilogo_auto',
        title: 'Epílogo Dinâmico',
        background: ASSET_MANSION,
        bgmTheme: 'theme_peaceful',
        dialogues: [
          {
            id: 'tpl_d_end_2',
            speaker: 'Narrador',
            text: 'A história encerra avaliando sua Honra final ({honra}).',
          },
        ],
        choices: [],
        isEnding: true,
        canvasPosition: { x: 480, y: 120 },
      },
    ],
    endings: [
      {
        id: 'tpl_ending_nobre',
        title: 'Legado de Honra',
        type: 'true',
        description: 'Sua retidão moral garantiu o melhor desfecho.',
        image: ASSET_MANSION,
        requiredConditions: [{ variableKey: 'honra', operator: '>=', value: 3 }],
      },
      {
        id: 'tpl_ending_sombrio',
        title: 'Caminho Solitário',
        type: 'bad',
        description: 'Suas escolhas egoístas cobraram um preço alto.',
        image: ASSET_MANSION,
        requiredConditions: [{ variableKey: 'honra', operator: '<=', value: -3 }],
      },
    ],
  },
];
