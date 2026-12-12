import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import JSZip from 'jszip';

import {
  AUTOSAVE_SLOT_NUMBER,
  CURRENT_SCHEMA_VERSION,
  ENGINE_VERSION,
  MANUAL_SAVE_SLOT_COUNT,
  VNProject,
} from '../src/types/vn';
import { SAMPLE_PROJECT_CAFE, SAMPLE_PROJECT_VESPER } from '../src/data/sampleProjects';
import { migrateVNProject } from '../src/utils/schemaMigration';
import {
  buildStorySdkFiles,
  generateCapabilitiesManifest,
  generateProjectTemplate,
  generateStorySdkZipBlob,
} from '../src/utils/storySdk';
import { validateProjectStrict } from '../src/utils/projectValidator';
import {
  applyModularImport,
  buildModularExportPackage,
  previewModularImport,
} from '../src/utils/modularIo';
import {
  applyAutoMockupsToProject,
  buildAssetManifest,
  generateAssetMockupDataUrl,
  replaceAssetGloballyInProject,
  scanProjectAssetUsages,
} from '../src/utils/assetManager';
import { createDefaultAssetLibrary } from '../src/utils/assetLibraryStorage';
import {
  applyTemplateToProject,
  exportTemplateToJsonString,
  parseAndValidateTemplateJson,
} from '../src/utils/templateManager';
import { BUILT_IN_MECHANIC_TEMPLATES } from '../src/data/mechanicTemplates';
import { simulateProjectRoutes } from '../src/utils/routeSimulator';
import { validateAgainstJsonSchema2020_12 } from '../src/utils/projectValidator';
import {
  computeProjectRepairDiff,
  validateAndRepairVNProject,
} from '../src/utils/fallbackRegistry';
import {
  analyzeProjectImportJson,
  deleteProject,
  deleteSaveSlot,
  formatPlayTime,
  getAutosaveSlot,
  getSaveSlots,
  getStoredProjects,
  importProjectFromJson,
  normalizeSaveState,
  sanitizeSaveThumbnail,
  saveAutosave,
  saveGameSlot,
} from '../src/utils/storage';
import {
  validateModularSelectionDependencies,
} from '../src/utils/modularIo';
import {
  applyChoiceEffects,
  applyCombineItems,
  applyHotspotEffects,
  applyUseItem,
  applyVariableEffects,
  evaluateCompoundConditions,
  evaluateHotspotState,
  evaluateSceneChoices,
  evaluateVariableCondition,
  findNextDisplayableDialogueIndex,
  getItemLifecycle,
  isItemActionableForUse,
  isVariableShownInFooter,
  isVariableVisibleToPlayer,
  itemHasAnyRecipe,
  resolveConditionalTarget,
  resolveEffectiveSceneFx,
  resolveEndingForScene,
  resolveFxState,
  resolvePacSceneStatus,
  shouldDisplayDialogue,
} from '../src/utils/storyUtils';
import {
  normalizeSvgDataUri,
  resolveItemGraphicUrl,
} from '../src/utils/itemArtwork';
import {
  auditProjectPortability,
  exportForLocalPc,
  exportForSteamDesktop,
  generateStandaloneGameHtml,
  safeSerializeJsonForHtmlScript,
} from '../src/utils/gameExporter';

test('1. Schema migration upgrades legacy unversioned projects without altering narrative logic', () => {
  const legacyRaw = {
    id: 'legado_v1',
    title: 'Projeto Antigo',
    description: 'Teste',
    author: 'Autor',
    version: '1.0.0',
    createdAt: 1000,
    updatedAt: 1000,
    thumbnail: '/src/images/vn_mystery_mansion_1793207565747.jpg',
    initialSceneId: 'cena_1',
    titleScreen: {
      title: 'Projeto Antigo',
      subtitle: 'Sub',
      background: '/src/images/vn_mystery_mansion_1793207565747.jpg',
      bgmTheme: 'theme_mystery',
      startButtonText: 'Iniciar',
      continueButtonText: 'Continuar',
      showEndingsGallery: true,
      showSettings: true,
      themeColor: '#f59e0b',
    },
    variables: [],
    scenes: [
      {
        id: 'cena_1',
        title: 'Cena 1',
        background: '/src/images/vn_mystery_mansion_1793207565747.jpg',
        dialogues: [{ id: 'd1', speaker: 'Narrador', text: 'Oi' }],
        choices: [{ id: 'c1', text: 'Ir', targetSceneId: 'cena_que_nao_existe' }],
      },
    ],
    endings: [],
    settings: { textSpeed: 25, autoSpeed: 1800, soundEnabled: true, bgmVolume: 0.4, sfxVolume: 0.5 },
  };

  const res = migrateVNProject(legacyRaw);
  assert.equal(res.fromVersion, 1);
  assert.equal(res.toVersion, CURRENT_SCHEMA_VERSION);
  assert.equal((res.project as unknown as VNProject).schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.equal(
    (res.project as unknown as VNProject).thumbnail,
    '/src/images/environments/vn_mystery_mansion_1793207565747.jpg'
  );
  // Broken targetSceneId MUST NOT be silently repaired by migration
  assert.equal(
    (res.project as unknown as VNProject).scenes[0].choices[0].targetSceneId,
    'cena_que_nao_existe'
  );
});

test('2. Story SDK generates synced schema, capabilities, template, docs, examples, and valid ZIP', async () => {
  const files = buildStorySdkFiles();
  const requiredFiles = [
    'project.schema.json',
    'capabilities.json',
    'project.template.json',
    'mechanics-reference.md',
    'asset-guide.md',
    'examples/complete-project.example.json',
    'examples/investigation-pac.example.json',
    'examples/relationships-affinity.example.json',
    'examples/inventory-crafting.example.json',
    'examples/conditional-branching.example.json',
    'examples/conditional-endings.example.json',
    'examples/nvl-literary-mode.example.json',
  ] as const;

  for (const key of requiredFiles) {
    assert.ok(files[key] && files[key].length > 20, `Arquivo ausente ou vazio no SDK: ${key}`);
  }

  const caps = generateCapabilitiesManifest() as Record<string, unknown>;
  assert.equal(caps.engineVersion, ENGINE_VERSION);
  assert.equal(caps.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.equal((caps.supportedFeatures as Record<string, boolean>).randomEvents, false);
  assert.equal((caps.supportedFeatures as Record<string, boolean>).choiceTimers, false);

  const lib = createDefaultAssetLibrary();
  const templateReport = validateProjectStrict(generateProjectTemplate(), { assetLibrary: lib });
  assert.equal(templateReport.summary.errors, 0, 'project.template.json deve ser válido sem erros');

  for (const exKey of requiredFiles.filter((k) => k.startsWith('examples/'))) {
    const parsedExample = JSON.parse(files[exKey]);
    const report = validateProjectStrict(parsedExample, { assetLibrary: lib });
    assert.equal(
      report.summary.errors,
      0,
      `Exemplo ${exKey} falhou na validação estrita: ${JSON.stringify(report.issues)}`
    );
  }

  const blob = await generateStorySdkZipBlob(SAMPLE_PROJECT_VESPER);
  const buffer = await blob.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);
  for (const key of requiredFiles) {
    assert.ok(zip.file(key), `ZIP do Story SDK não contém ${key}`);
  }
});

test('3. Strict Project Validator detects errors/warnings/info without mutating narrative logic', () => {
  const lib = createDefaultAssetLibrary();

  // Built-in samples must have 0 errors
  assert.equal(validateProjectStrict(SAMPLE_PROJECT_VESPER, { assetLibrary: lib }).summary.errors, 0);
  assert.equal(validateProjectStrict(SAMPLE_PROJECT_CAFE, { assetLibrary: lib }).summary.errors, 0);

  const brokenProject: VNProject = {
    ...generateProjectTemplate(),
    scenes: [
      {
        id: 'loop_a',
        title: 'Loop A',
        background: '',
        dialogues: [{ id: 'd1', speaker: 'Narrador', text: 'Preso em loop' }],
        choices: [
          {
            id: 'c_loop',
            text: 'Ir para Loop B',
            targetSceneId: 'loop_b',
            conditions: [
              { variableKey: 'coragem', operator: '>=', value: 5 },
              { variableKey: 'coragem', operator: '<=', value: 2 },
            ],
            conditionLogic: 'all',
          },
          {
            id: 'c_missing_target',
            text: 'Link Quebrado',
            targetSceneId: 'cena_inexistente',
            requiredItemId: 'item_fantasma',
          },
        ],
      },
      {
        id: 'loop_b',
        title: 'Loop B',
        background: 'mansion',
        dialogues: [{ id: 'd2', speaker: 'Narrador', text: 'Volta para Loop A' }],
        choices: [{ id: 'c_back', text: 'Voltar', targetSceneId: 'loop_a' }],
      },
      {
        id: 'dead_orphan',
        title: 'Cena Órfã Sem Saída',
        background: 'mansion',
        dialogues: [{ id: 'd3', speaker: 'Narrador', text: 'Beco sem saída' }],
        choices: [],
      },
    ],
    initialSceneId: 'loop_a',
  };

  const snapshotBefore = JSON.stringify(brokenProject);
  const report = validateProjectStrict(brokenProject, { assetLibrary: lib });
  // Ensure strict validator does NOT mutate project
  assert.equal(JSON.stringify(brokenProject), snapshotBefore);

  assert.equal(report.valid, false);
  const codes = new Set(report.issues.map((i) => i.code));
  assert.ok(codes.has('CONTRADICTORY_CHOICE_CONDITIONS'));
  assert.ok(codes.has('BROKEN_CHOICE_TARGET'));
  assert.ok(codes.has('INVALID_ITEM_REF'));
  assert.ok(codes.has('DEAD_END_SCENE'));
  assert.ok(codes.has('UNREACHABLE_SCENE'));
  assert.ok(codes.has('LOOP_TRAP'));
  assert.ok(codes.has('UNREACHABLE_ENDING'));
  assert.ok(codes.has('MISSING_OR_PENDING_ASSET'));
  assert.ok(report.issues.some((i) => i.target?.tab === 'SCRIPT' || i.target?.tab === 'CANVAS'));
});

test('4. Modular Import/Export supports selective partial import, conflict detection & preservation', () => {
  const lib = createDefaultAssetLibrary();
  const categories = [
    'scenes',
    'characters',
    'choices',
    'variables',
    'inventory',
    'assets',
    'endings',
  ] as const;

  for (const cat of categories) {
    const pkg = buildModularExportPackage(SAMPLE_PROJECT_VESPER, cat, lib);
    assert.equal(pkg.format, 'vn-studio-module');
    assert.equal(pkg.moduleType, cat);
  }

  // Export scenes from Vesper and partially import into Cafe
  const vesperScenesPkg = buildModularExportPackage(SAMPLE_PROJECT_VESPER, 'scenes', lib);
  const preview = previewModularImport(SAMPLE_PROJECT_CAFE, vesperScenesPkg, undefined, lib);
  assert.equal(preview.valid, true);
  assert.equal(preview.entries.length, SAMPLE_PROJECT_VESPER.scenes.length);

  // Select ONLY the first scene from Vesper; unselected scenes must NOT be added
  const firstKey = preview.entries[0].key;
  const applyRes = applyModularImport(SAMPLE_PROJECT_CAFE, preview, [firstKey], 'skip', lib);
  assert.equal(applyRes.appliedCount, 1);
  assert.equal(
    applyRes.updatedProject.scenes.length,
    SAMPLE_PROJECT_CAFE.scenes.length + 1
  );

  // Importing same scene again triggers conflict detection
  const conflictPreview = previewModularImport(
    applyRes.updatedProject,
    vesperScenesPkg,
    undefined,
    lib
  );
  assert.equal(conflictPreview.totalConflicts, 1);

  // Rename conflict strategy generates unique ID while keeping original intact
  const renameRes = applyModularImport(
    applyRes.updatedProject,
    conflictPreview,
    [firstKey],
    'rename',
    lib
  );
  assert.equal(
    renameRes.updatedProject.scenes.length,
    applyRes.updatedProject.scenes.length + 1
  );
  assert.ok(Object.keys(renameRes.renamedMap).length === 1);
});

test('5. Asset Manager tracks usages, globally replaces references, generates SVG mockups, and builds manifest', () => {
  const lib = createDefaultAssetLibrary();
  const usages = scanProjectAssetUsages(SAMPLE_PROJECT_VESPER, lib);
  assert.ok(usages.length > 0);

  const customAssetUrl = '/src/images/environments/custom_hall.jpg';
  const replaced = replaceAssetGloballyInProject(
    SAMPLE_PROJECT_VESPER,
    SAMPLE_PROJECT_VESPER.scenes[0].background,
    customAssetUrl
  );
  assert.ok(replaced.replacementsCount > 1);
  assert.equal(replaced.updatedProject.scenes[0].background, customAssetUrl);

  // Missing asset auto-mockup
  const projectWithMissing: VNProject = JSON.parse(JSON.stringify(generateProjectTemplate()));
  projectWithMissing.scenes[0].background = '';
  const mockupResult = applyAutoMockupsToProject(projectWithMissing, lib);
  assert.equal(mockupResult.appliedCount, 1);
  assert.ok(mockupResult.updatedProject.scenes[0].background.startsWith('data:image/svg+xml'));

  const directSvg = generateAssetMockupDataUrl('character', 'Teste', 'id_1');
  assert.ok(directSvg.startsWith('data:image/svg+xml'));

  const manifest = buildAssetManifest(lib, SAMPLE_PROJECT_VESPER);
  assert.ok(manifest.assets.length >= lib.characters.length + lib.backgrounds.length);
  const detectiveEntry = manifest.assets.find((a) => a.id === 'detective');
  assert.ok(detectiveEntry && detectiveEntry.usages.length > 0);
});

test('6. Reusable Mechanic Templates can be exported, imported, and safely applied without ID collisions', () => {
  assert.ok(BUILT_IN_MECHANIC_TEMPLATES.length >= 6);
  const pacTpl = BUILT_IN_MECHANIC_TEMPLATES[0];

  const jsonStr = exportTemplateToJsonString(pacTpl);
  const parsed = parseAndValidateTemplateJson(jsonStr);
  assert.equal(parsed.valid, true);
  assert.equal(parsed.template?.name, pacTpl.name);

  // Apply twice with different prefixes into base template project
  const base = generateProjectTemplate();
  const apply1 = applyTemplateToProject(base, pacTpl, { idPrefix: 'a_' });
  const apply2 = applyTemplateToProject(apply1.updatedProject, pacTpl, { idPrefix: 'b_' });

  assert.equal(
    apply2.updatedProject.scenes.length,
    base.scenes.length + pacTpl.scenes.length * 2
  );
});

test('7. Headless Route Simulator verifies ending reachability, crafting unlocks, soft-locks, and exploration limits', () => {
  // Cafe is finite (DAG): reaches all 5 scenes and both romance & friendship endings exhaustively
  const cafeSim = simulateProjectRoutes(SAMPLE_PROJECT_CAFE);
  assert.equal(cafeSim.inconclusive, false);
  assert.equal(cafeSim.metrics.reachableScenesCount, 5);
  assert.equal(cafeSim.metrics.reachableEndingsCount, 2);
  assert.equal(cafeSim.metrics.softLocksCount, 0);

  // Tiny state budget on an otherwise exhaustive project flags inconclusive cleanly
  const boundedSim = simulateProjectRoutes(SAMPLE_PROJECT_CAFE, { maxStates: 2, maxDepth: 40 });
  assert.equal(boundedSim.inconclusive, true);
  assert.equal(boundedSim.metrics.exploredStates, 2);
  assert.ok(boundedSim.inconclusiveReason);

  // Vesper reaches all 9 scenes and all 3 endings (including c_fuse_secret unlocked via item crafting) and detects loops
  const vesperSim = simulateProjectRoutes(SAMPLE_PROJECT_VESPER);
  assert.equal(vesperSim.metrics.reachableScenesCount, 9);
  assert.equal(vesperSim.metrics.reachableEndingsCount, 3);
  assert.equal(vesperSim.metrics.softLocksCount, 0);
  assert.ok(vesperSim.metrics.loopsObservedCount > 0);
  assert.equal(vesperSim.inconclusive, true); // Infinite stat loop hits exploration ceiling cleanly

  // Explicit soft-lock detection check
  const softLockProj = generateProjectTemplate();
  softLockProj.scenes[0].choices = [];
  softLockProj.scenes[0].isEnding = false;
  softLockProj.scenes[0].nextSceneId = undefined;
  const softLockSim = simulateProjectRoutes(softLockProj);
  assert.equal(softLockSim.inconclusive, false);
  assert.equal(softLockSim.metrics.softLocksCount, 1);
  assert.equal(softLockSim.unreachableEndings.length, softLockProj.endings.length);
});

test('8. Draft 2020-12 schema validates template, all 7 Story SDK examples, samples, and safely rejects malformed inputs', () => {
  const files = buildStorySdkFiles();
  const schemaObj = JSON.parse(files['project.schema.json']);

  const allProjects: Array<[string, unknown]> = [
    ['project.template.json', generateProjectTemplate()],
    ['SAMPLE_PROJECT_VESPER', SAMPLE_PROJECT_VESPER],
    ['SAMPLE_PROJECT_CAFE', SAMPLE_PROJECT_CAFE],
    ...(Object.keys(files) as Array<keyof typeof files>)
      .filter((k) => k.startsWith('examples/'))
      .map((k): [string, unknown] => [k, JSON.parse(files[k])]),
  ];

  for (const [label, proj] of allProjects) {
    const schemaIssues = validateAgainstJsonSchema2020_12(proj, schemaObj);
    assert.equal(
      schemaIssues.length,
      0,
      `${label} falhou no JSON Schema Draft 2020-12: ${JSON.stringify(schemaIssues)}`
    );
  }

  // Malformed inputs must never throw exceptions
  assert.equal(validateProjectStrict(null).valid, false);
  assert.equal(validateProjectStrict('not-an-object').valid, false);
  assert.equal(
    validateProjectStrict({ scenes: [null, { dialogues: 'bad', choices: 123 }] }).valid,
    false
  );

  // Nested schema catches invalid variableEffects non-number, wrong schemaVersion, and unknown enum
  const badNested = JSON.parse(JSON.stringify(generateProjectTemplate()));
  badNested.schemaVersion = 999;
  badNested.scenes[0].dialogueMode = 'invalid_mode';
  badNested.scenes[0].choices[0].variableEffects = { coragem: 'nan_string' };
  const nestedIssues = validateAgainstJsonSchema2020_12(badNested, schemaObj);
  assert.ok(nestedIssues.length >= 2);
  const strictBad = validateProjectStrict(badNested);
  assert.equal(strictBad.valid, false);
  assert.ok(strictBad.issues.some((i) => i.category === 'schema'));
});

test('9. Validation/Repair separation computes explicit diffs, preserves broken choice targets by default, and supports copy & quota errors on import', () => {
  const brokenRaw = JSON.parse(JSON.stringify(generateProjectTemplate()));
  brokenRaw.scenes[0].background = '';
  brokenRaw.scenes[0].choices[0].targetSceneId = 'destino_inexistente';

  // Default validateAndRepairVNProject must NOT rewrite broken choice target
  const noRedirectReport = validateAndRepairVNProject(brokenRaw);
  assert.equal(
    noRedirectReport.fixedProject.scenes[0].choices[0].targetSceneId,
    'destino_inexistente'
  );
  assert.ok(noRedirectReport.errors.length > 0);

  // Explicit opt-in redirects target and produces diff
  const optInReport = validateAndRepairVNProject(brokenRaw, { repairBrokenChoiceTargets: true });
  assert.notEqual(
    optInReport.fixedProject.scenes[0].choices[0].targetSceneId,
    'destino_inexistente'
  );
  const diffs = computeProjectRepairDiff(brokenRaw, optInReport.fixedProject);
  assert.ok(diffs.length > 0);

  // Mock localStorage to verify collision copy strategy and QuotaExceededError propagation
  const prevDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const store = new Map<string, string>();
  let simulateQuotaError = false;

  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (simulateQuotaError) {
          const err = new Error('Quota exceeded');
          err.name = 'QuotaExceededError';
          throw err;
        }
        store.set(k, v);
      },
      removeItem: (k: string) => store.delete(k),
    },
  });

  try {
    const validSample = generateProjectTemplate();
    validSample.id = 'proj_colisao_teste';
    const jsonText = JSON.stringify(validSample);

    const firstImport = importProjectFromJson(jsonText);
    assert.equal(firstImport.saved, true);
    assert.equal(firstImport.collisionDetected, false);

    // Second import detects collision
    const analysis = analyzeProjectImportJson(jsonText);
    assert.equal(analysis.parseOk, true);
    assert.equal(analysis.collisionDetected, true);

    const copyImport = importProjectFromJson(jsonText, { collisionStrategy: 'copy' });
    assert.equal(copyImport.saved, true);
    assert.equal(copyImport.importedAsCopy, true);
    assert.notEqual(copyImport.fixedProject.id, validSample.id);

    // Target replacement updates existing project in-place even when incoming JSON has a different ID
    const countBeforeReplace = getStoredProjects().length;
    const refinedPayload = {
      ...generateProjectTemplate(),
      id: 'id_gerado_por_ia_externa',
      title: 'Título Refinado V2',
    };
    const replaceRes = importProjectFromJson(JSON.stringify(refinedPayload), {
      targetProjectId: validSample.id,
    });
    assert.equal(replaceRes.saved, true);
    assert.equal(replaceRes.replacedExistingProject, true);
    assert.equal(replaceRes.fixedProject.id, validSample.id);
    assert.equal(replaceRes.fixedProject.title, 'Título Refinado V2');
    assert.equal(getStoredProjects().length, countBeforeReplace);

    // Deleting a copy removes it cleanly without creating duplicates
    assert.equal(deleteProject(copyImport.fixedProject.id), true);
    assert.equal(getStoredProjects().length, countBeforeReplace - 1);

    // Quota exceeded must fail loudly with storageResult.ok === false
    simulateQuotaError = true;
    const quotaFail = importProjectFromJson(jsonText, { collisionStrategy: 'copy' });
    assert.equal(quotaFail.saved, false);
    assert.equal(quotaFail.storageResult.ok, false);
    assert.equal(quotaFail.storageResult.quotaExceeded, true);
  } finally {
    if (prevDescriptor) {
      Object.defineProperty(globalThis, 'localStorage', prevDescriptor);
    } else {
      delete (globalThis as Record<string, unknown>).localStorage;
    }
  }
});

test('10. Modular I/O handles endingConditions, validates effective selection dependencies only, and propagates renames across references', () => {
  const lib = createDefaultAssetLibrary();

  // 10a. endingConditions round-trip in 'variables' module
  const sourceCondEnd = JSON.parse(buildStorySdkFiles()['examples/conditional-endings.example.json']) as VNProject;
  const targetEmptyCond = generateProjectTemplate();
  targetEmptyCond.endings = [
    { id: 'end_karma_bom', title: 'Guardião', type: 'true', description: 'Sem regras ainda' },
  ];
  const varsPkg = buildModularExportPackage(sourceCondEnd, 'variables', lib);
  const varsPreview = previewModularImport(targetEmptyCond, varsPkg, 'variables', lib);
  const endCondEntry = varsPreview.entries.find((e) => e.kind === 'ending_condition' && e.id === 'end_karma_bom');
  assert.ok(endCondEntry, 'Deve listar ending_condition no preview');
  const appliedVars = applyModularImport(
    targetEmptyCond,
    varsPreview,
    varsPreview.entries.map((e) => e.key),
    'overwrite',
    lib
  );
  assert.ok(
    (appliedVars.updatedProject.endings[0].requiredConditions || []).length > 0,
    'ending_condition deve ser aplicada ao final alvo'
  );

  // 10b. Effective post-selection dependency check flags recipe missing unselected item
  const invSrc = JSON.parse(buildStorySdkFiles()['examples/inventory-crafting.example.json']) as VNProject;
  const invPkg = buildModularExportPackage(invSrc, 'inventory', lib);
  const blankTarget = generateProjectTemplate();
  const invPreview = previewModularImport(blankTarget, invPkg, 'inventory', lib);
  const recipeOnlyKey = invPreview.entries.find((e) => e.kind === 'recipe')!.key;
  const missingItemIssues = validateModularSelectionDependencies(
    blankTarget,
    invPreview,
    [recipeOnlyKey],
    'skip'
  );
  assert.ok(
    missingItemIssues.some((iss) => iss.severity === 'error'),
    'Deve alertar erro quando receita é selecionada sem seus itens'
  );

  // When both ingredients and result items are selected too, zero dependency errors
  const allInvKeys = invPreview.entries.map((e) => e.key);
  const okIssues = validateModularSelectionDependencies(blankTarget, invPreview, allInvKeys, 'skip');
  assert.equal(okIssues.filter((i) => i.severity === 'error').length, 0);

  // 10c. Rename propagation across scenes/choices/variables/items/recipes
  const renameTarget = generateProjectTemplate();
  const clashPkg = buildModularExportPackage(generateProjectTemplate(), 'scenes', lib);
  const clashPreview = previewModularImport(renameTarget, clashPkg, 'scenes', lib);
  const clashKeys = clashPreview.entries.map((e) => e.key);
  const renamedRes = applyModularImport(renameTarget, clashPreview, clashKeys, 'rename', lib);
  const newInitId = renamedRes.renamedMap['cena_inicial'];
  const newFinalId = renamedRes.renamedMap['cena_final'];
  assert.ok(newInitId && newFinalId);
  const renamedScene = renamedRes.updatedProject.scenes.find((s) => s.id === newInitId);
  assert.equal(
    renamedScene?.choices[0].targetSceneId,
    newFinalId,
    'Escolha na cena renomeada deve apontar para o novo ID renomeado da cena destino'
  );
});

test('11. Simulator avoids dialogue replay on PAC self-loops, honors showInventoryFooter, keeps optional crafting, and resolves endings at maxDepth', () => {
  // 11a. PAC self-loop must NOT replay entry dialogue variableEffects on re-explore
  const pacLoopProj: VNProject = {
    ...generateProjectTemplate(),
    variables: [
      { id: 'v_pts', key: 'pts', name: 'Pontos', initialValue: 0, visibleToPlayer: true },
    ],
    items: [
      { id: 'item_a', name: 'Item A', description: 'A', icon: 'Key', category: 'tool', usable: true, consumeOnUse: true, variableEffectsOnUse: { pts: 10 } },
    ],
    scenes: [
      {
        id: 'pac_entry',
        title: 'Sala PAC',
        mode: 'point_and_click',
        background: 'mansion',
        dialogues: [
          { id: 'd1', speaker: 'Narrador', text: 'Entrada única', variableEffects: { pts: 1 } },
        ],
        hotspots: [
          { id: 'h_get', title: 'Pegar A', x: 30, y: 40, actionType: 'collect_item', itemRewardId: 'item_a', consumedOnce: true },
          { id: 'h_inspect', title: 'Só Olhar', x: 50, y: 40, actionType: 'inspect_dialogue', customDialogueText: 'Nada muda' },
        ],
        choices: [
          {
            id: 'c_need_11',
            text: 'Exigir pts == 11 (1 entrada + 10 uso)',
            targetSceneId: 'pac_win',
            condition: { variableKey: 'pts', operator: '==', value: 11 },
          },
        ],
      },
      {
        id: 'pac_win',
        title: 'Vitoria',
        background: 'mansion',
        dialogues: [{ id: 'd2', speaker: 'Narrador', text: 'Fim' }],
        choices: [],
        isEnding: true,
        endingId: 'final_1',
      },
    ],
  };

  const pacSim = simulateProjectRoutes(pacLoopProj);
  assert.equal(pacSim.metrics.reachableEndingsCount, 1);
  // Final pts must be exactly 11 (entry counted once + use_item +10), never replayed into 12+
  assert.equal(pacSim.reachableEndings[0].finalVariables.pts, 11);

  // If showInventoryFooter is false, player cannot use_item to get pts == 11 -> ending becomes unreachable & triggers soft-lock!
  const hiddenFooterProj = JSON.parse(JSON.stringify(pacLoopProj)) as VNProject;
  hiddenFooterProj.settings.showInventoryFooter = false;
  const hiddenSim = simulateProjectRoutes(hiddenFooterProj);
  assert.equal(hiddenSim.metrics.reachableEndingsCount, 0);
  assert.ok(hiddenSim.metrics.softLocksCount > 0);

  // 11b. PAC with only an inspect hotspot and no exits is flagged as soft-lock
  const inspectOnlyPac: VNProject = {
    ...generateProjectTemplate(),
    scenes: [
      {
        id: 'cena_inicial',
        title: 'PAC Sem Saída',
        mode: 'point_and_click',
        background: 'mansion',
        dialogues: [{ id: 'd1', speaker: 'Narrador', text: 'Preso' }],
        hotspots: [
          { id: 'hs_only_inspect', title: 'Quadro', x: 50, y: 50, actionType: 'inspect_dialogue', customDialogueText: 'Apenas pintura' },
        ],
        choices: [],
      },
    ],
  };
  const inspectSoftLock = simulateProjectRoutes(inspectOnlyPac);
  assert.equal(inspectSoftLock.metrics.softLocksCount, 1);

  // 11c. Ending reached cleanly at depth === maxDepth
  const twoSceneProj = generateProjectTemplate(); // depth 0 (cena_inicial) -> depth 1 (cena_final)
  const exactDepthSim = simulateProjectRoutes(twoSceneProj, { maxDepth: 1, maxStates: 50 });
  assert.equal(exactDepthSim.inconclusive, false);
  assert.equal(exactDepthSim.metrics.reachableEndingsCount, 1);
});

test('12. Cross-runtime parity covers all 6 operators, ending resolution, safe HTML script escaping, expression sprites, and portability audit', () => {
  // All 6 operators consistency
  const vars = { x: 5 };
  assert.equal(evaluateVariableCondition({ variableKey: 'x', operator: '>=', value: 5 }, vars), true);
  assert.equal(evaluateVariableCondition({ variableKey: 'x', operator: '<=', value: 5 }, vars), true);
  assert.equal(evaluateVariableCondition({ variableKey: 'x', operator: '==', value: 5 }, vars), true);
  assert.equal(evaluateVariableCondition({ variableKey: 'x', operator: '!=', value: 4 }, vars), true);
  assert.equal(evaluateVariableCondition({ variableKey: 'x', operator: '>', value: 4 }, vars), true);
  assert.equal(evaluateVariableCondition({ variableKey: 'x', operator: '<', value: 6 }, vars), true);

  // resolveEndingForScene matches routeSimulator ending selection
  const condEndProj = JSON.parse(buildStorySdkFiles()['examples/conditional-endings.example.json']) as VNProject;
  const goodEnd = resolveEndingForScene(condEndProj, undefined, { karma: 5 });
  const badEnd = resolveEndingForScene(condEndProj, undefined, { karma: -5 });
  assert.equal(goodEnd?.id, 'end_karma_bom');
  assert.equal(badEnd?.id, 'end_karma_ruim');

  // Safe HTML script escaping handles </script>, <!--, -->, U+2028, U+2029
  const dangerous = { msg: '</script><script>alert(1)</script><!-- -->\u2028\u2029' };
  const escaped = safeSerializeJsonForHtmlScript(dangerous);
  assert.equal(escaped.includes('</script>'), false);
  assert.equal(escaped.includes('<!--'), false);
  assert.equal(escaped.includes('\u2028'), false);
  assert.equal(escaped.includes('\u2029'), false);

  // Standalone HTML embeds literal dialogue containing </script> safely and preserves expression sprites + showInventoryFooter
  const exportProj = JSON.parse(JSON.stringify(generateProjectTemplate())) as VNProject;
  exportProj.scenes[0].dialogues[0].text = 'Texto seguro </script><!-- teste -->';
  exportProj.settings.showInventoryFooter = false;
  const customLib = createDefaultAssetLibrary();
  customLib.characters[0].expressions = {
    ...(customLib.characters[0].expressions || {}),
    happy: '/src/images/characters/custom_happy.png',
  };
  const html = generateStandaloneGameHtml(exportProj, 'generic', { assetLibrary: customLib });
  assert.equal(html.includes('</script><!-- teste -->'), false);
  assert.ok(html.includes('\\u003c/script\\u003e'));
  assert.ok(html.includes('custom_happy.png'));
  assert.ok(html.includes('evalVarCond'));
  assert.ok(html.includes('resolveEnding'));

  // Portability audit flags external URLs cleanly
  const extProj = JSON.parse(JSON.stringify(generateProjectTemplate())) as VNProject;
  extProj.scenes[0].background = 'https://example.com/remote-bg.jpg';
  const audit = auditProjectPortability(extProj, customLib);
  assert.equal(audit.portableOfflineHtml, false);
  assert.ok(audit.externalUrls.includes('https://example.com/remote-bg.jpg'));
});

test('13. Player Runtime rules hide locked choices by default, support showWhenLocked opt-in, enforce variable visibility, and re-evaluate live state', () => {
  const proj: VNProject = {
    ...generateProjectTemplate(),
    variables: [
      { id: 'v_vis', key: 'coragem', name: 'Coragem', initialValue: 1, visibleToPlayer: true, showInFooter: true },
      { id: 'v_no_footer', key: 'reputacao', name: 'Reputação', initialValue: 3, visibleToPlayer: true, showInFooter: false },
      { id: 'v_internal', key: 'segredo_debug', name: 'Segredo Interno', initialValue: 0, visibleToPlayer: false, showInFooter: true },
    ],
    items: [
      { id: 'it_chave', name: 'Chave', description: 'Abre portas', icon: 'Key', category: 'key' },
    ],
    scenes: [
      {
        id: 'cena_inicial',
        title: 'Escolha Dinâmica',
        background: 'mansion',
        dialogues: [
          { id: 'd_cond', speaker: 'Narrador', text: 'Fala secreta', condition: { variableKey: 'segredo_debug', operator: '>=', value: 1 } },
          { id: 'd_vis', speaker: 'Narrador', text: 'Fala normal' },
        ],
        choices: [
          {
            id: 'c_hidden_cond',
            text: 'Exige Coragem >= 5 (oculta por padrão)',
            targetSceneId: 'cena_final',
            condition: { variableKey: 'coragem', operator: '>=', value: 5 },
            conditionFailedMessage: 'Falta coragem',
          },
          {
            id: 'c_opt_in_item',
            text: 'Usar Chave (exibe desabilitada)',
            targetSceneId: 'cena_final',
            requiredItemId: 'it_chave',
            requiredItemFailedMessage: 'Precisa da chave',
            showWhenLocked: true,
          },
          {
            id: 'c_open',
            text: 'Seguir em frente',
            targetSceneId: 'cena_final',
          },
        ],
      },
      {
        id: 'cena_final',
        title: 'Final',
        background: 'mansion',
        dialogues: [{ id: 'd_f', speaker: 'Narrador', text: 'Fim' }],
        choices: [],
        isEnding: true,
        endingId: 'final_1',
      },
    ],
  };

  // Variable visibility isolation: internal variable never leaks to player or footer even when showInFooter=true
  assert.equal(isVariableVisibleToPlayer(proj.variables[0]), true);
  assert.equal(isVariableShownInFooter(proj.variables[0]), true);
  assert.equal(isVariableVisibleToPlayer(proj.variables[1]), true);
  assert.equal(isVariableShownInFooter(proj.variables[1]), false);
  assert.equal(isVariableVisibleToPlayer(proj.variables[2]), false);
  assert.equal(isVariableShownInFooter(proj.variables[2]), false);

  // applyVariableEffects excludes internal variables from player-facing visibleChanges
  const fx = applyVariableEffects(
    { coragem: 1, reputacao: 3, segredo_debug: 0 },
    { coragem: 2, segredo_debug: 1 },
    proj.variables
  );
  assert.equal(fx.variables.segredo_debug, 1);
  assert.equal(fx.visibleChanges.some((txt) => txt.includes('Segredo')), false);
  assert.equal(fx.visibleChanges.some((txt) => txt.includes('Coragem')), true);

  // Conditional dialogue responds immediately to state mutation without needing scene reload
  assert.equal(findNextDisplayableDialogueIndex(proj.scenes[0], 0, { segredo_debug: 0 }, []), 1);
  assert.equal(shouldDisplayDialogue(proj.scenes[0].dialogues[0], { segredo_debug: 1 }, []), true);
  assert.equal(findNextDisplayableDialogueIndex(proj.scenes[0], 0, { segredo_debug: 1 }, []), 0);

  // Default state: c_hidden_cond is hidden, c_opt_in_item is shown locked, c_open is unlocked
  const eval1 = evaluateSceneChoices(proj.scenes[0].choices, { coragem: 1 }, [], proj.items);
  assert.equal(eval1.allLocked, false);
  assert.deepEqual(eval1.visibleChoices.map((e) => e.choice.id), ['c_opt_in_item', 'c_open']);
  assert.equal(eval1.visibleChoices[0].lock.isLocked, true);
  assert.equal(eval1.visibleChoices[0].lock.reason, 'Precisa da chave');

  // Dynamic re-evaluation after acquiring item & raising variable
  const eval2 = evaluateSceneChoices(proj.scenes[0].choices, { coragem: 5 }, ['it_chave'], proj.items);
  assert.deepEqual(eval2.visibleChoices.map((e) => e.choice.id), ['c_hidden_cond', 'c_opt_in_item', 'c_open']);
  assert.equal(eval2.visibleChoices.every((e) => !e.lock.isLocked), true);

  // All-locked scene with zero visible choices still reports allLocked === true
  const onlyHiddenLocked = [proj.scenes[0].choices[0]];
  const evalEmpty = evaluateSceneChoices(onlyHiddenLocked, { coragem: 0 }, [], proj.items);
  assert.equal(evalEmpty.visibleChoices.length, 0);
  assert.equal(evalEmpty.allLocked, true);
});

test('14. Story SDK schema, capabilities, and Project Validator stay aligned with showWhenLocked and runtime refinements', () => {
  const sdkFiles = buildStorySdkFiles();
  const schema = JSON.parse(sdkFiles['project.schema.json']);
  assert.ok(schema.$defs?.VNChoice?.properties?.showWhenLocked, 'Schema deve incluir VNChoice.showWhenLocked');

  const caps = generateCapabilitiesManifest() as Record<string, unknown>;
  const features = caps.supportedFeatures as Record<string, unknown>;
  assert.equal(features.defaultHiddenLockedChoices, true);
  assert.equal(features.perChoiceShowWhenLockedOptIn, true);
  const sem = caps.runtimeSemantics as Record<string, unknown>;
  assert.ok(sem.dialogueLayoutModes, 'capabilities.json runtimeSemantics deve documentar dialogueLayoutModes');
  assert.ok(sem.lockedChoicesBehavior, 'capabilities.json runtimeSemantics deve documentar lockedChoicesBehavior');
  assert.ok(sem.variableVisibilityIsolation, 'capabilities.json runtimeSemantics deve documentar variableVisibilityIsolation');

  // Valid project with showWhenLocked=true passes Draft 2020-12 and strict validator
  const projOk = generateProjectTemplate();
  projOk.scenes[0].choices[0].showWhenLocked = true;
  assert.equal(validateAgainstJsonSchema2020_12(projOk).length, 0);
  const reportOk = validateProjectStrict(projOk, { assetLibrary: createDefaultAssetLibrary() });
  assert.equal(reportOk.summary.errors, 0);

  // Invalid non-boolean showWhenLocked fails Draft 2020-12 validation
  const projBad = JSON.parse(JSON.stringify(projOk));
  projBad.scenes[0].choices[0].showWhenLocked = 'sim';
  assert.ok(validateAgainstJsonSchema2020_12(projBad).length > 0);

  // Custom lock message on hidden-by-default choice surfaces helpful info diagnostic
  const projMsgHidden = JSON.parse(JSON.stringify(generateProjectTemplate())) as VNProject;
  projMsgHidden.scenes[0].choices[0].condition = { variableKey: 'coragem', operator: '>=', value: 2 };
  projMsgHidden.scenes[0].choices[0].conditionFailedMessage = 'Aviso só aparece se showWhenLocked=true';
  const infoReport = validateProjectStrict(projMsgHidden, { assetLibrary: createDefaultAssetLibrary() });
  assert.equal(infoReport.summary.errors, 0);
  assert.ok(infoReport.issues.some((i) => i.code === 'LOCK_MESSAGE_ON_HIDDEN_CHOICE' && i.severity === 'info'));
});

test('15. Exported standalone HTML runtime enforces bottom ADV dock, NVL inline choices, showWhenLocked, variable isolation, global backpack crafting, and responsive layout', async () => {
  const proj = generateProjectTemplate();
  proj.variables.push({
    id: 'v_secret',
    key: 'secret_flag',
    name: 'Flag Debug Interna',
    initialValue: 0,
    visibleToPlayer: false,
    showInFooter: true,
  });
  proj.items = [
    { id: 'it_a', name: 'Pilha', description: 'Pilha', icon: 'Zap', category: 'tool' },
    { id: 'it_b', name: 'Lanterna', description: 'Lanterna', icon: 'Flashlight', category: 'tool' },
    { id: 'it_c', name: 'Lanterna Acesa', description: 'Acesa', icon: 'Sparkles', category: 'tool', usable: true },
  ];
  proj.itemRecipes = [
    { id: 'rec_1', itemAId: 'it_a', itemBId: 'it_b', resultItemId: 'it_c', consumeIngredients: true },
  ];
  proj.scenes[0].choices[0].showWhenLocked = false;

  const html = generateStandaloneGameHtml(proj, 'generic', {
    assetLibrary: createDefaultAssetLibrary(),
  });

  // 1. Bottom-docked ADV vs scrollable NVL with inline choices
  assert.ok(html.includes('id="adv-bottom-dock"'));
  assert.ok(html.includes('id="pac-observation-box"'));
  assert.ok(html.includes('nvl-choices-container'));
  assert.equal(html.includes('#choices-container {\n      position: absolute;\n      inset: 0;'), false);

  // 2. Hidden-by-default locked choices + showWhenLocked opt-in + all-locked rollback fallback
  assert.ok(html.includes('ch.showWhenLocked === true'));
  assert.ok(html.includes('Nenhuma escolha disponível neste estado'));

  // 3. Strict visibleToPlayer / showInFooter isolation across footer, attributes modal, ending summary, and toasts
  assert.ok(html.includes('function isVarVisibleToPlayer(v)'));
  assert.ok(html.includes('function isVarShownInFooter(v)'));
  assert.ok(html.includes('function getVisibleVarChangeLabels(effects)'));
  assert.ok(html.includes('ending-attributes-summary'));

  // 4. Global inventory & touch/click crafting + dynamic re-evaluation hooks
  assert.ok(html.includes('function refreshInteractiveViews()'));
  assert.ok(html.includes('function startCombineFromInspect()'));
  assert.ok(html.includes('id="backpack-combine-banner"'));
  assert.ok(html.includes('id="btn-combine-item"'));

  // 5. Responsive 100dvh viewport & localized modal scrolling
  assert.ok(html.includes('100dvh'));
  assert.ok(html.includes('@media (max-width: 640px)'));
  assert.ok(html.includes('modal-scroll-body'));

  // 6. Verify exported HTML inline <script> has valid JS syntax and exact variable/choice parity when evaluated
  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>\s*<\/body>/);
  assert.ok(scriptMatch && scriptMatch[1], 'HTML exportado deve conter bloco <script> válido');
  const scriptCode = scriptMatch[1];
  // Syntax validation via Function constructor (catches any JS syntax errors in template literal)
  assert.doesNotThrow(() => new Function(scriptCode));

  // Execute pure helper slice inside node:vm to verify exported runtime parity directly
  const vm = await import('node:vm');
  const sandbox: Record<string, unknown> = {};
  const initSliceEnd = scriptCode.indexOf('function updateRollbackButton()');
  assert.ok(initSliceEnd > 0);
  vm.runInNewContext(scriptCode.slice(0, initSliceEnd), sandbox);
  const runEval = vm.runInNewContext(
    `variables = { coragem: 1, secret_flag: 0 };
     inventory = [];
     ({
       visOk: isVarVisibleToPlayer(PROJECT.variables[0]),
       visSecret: isVarVisibleToPlayer(PROJECT.variables[1]),
       footerOk: isVarShownInFooter(PROJECT.variables[0]),
       footerSecret: isVarShownInFooter(PROJECT.variables[1]),
       toastLabels: getVisibleVarChangeLabels({ coragem: 2, secret_flag: 5 }),
       lockCheck: evalChoiceLock({ id: 'c', text: 'T', targetSceneId: 's', requiredItemId: 'it_a', requiredItemFailedMessage: 'Falta Pilha' })
     })`,
    sandbox
  ) as {
    visOk: boolean;
    visSecret: boolean;
    footerOk: boolean;
    footerSecret: boolean;
    toastLabels: string[];
    lockCheck: { isLocked: boolean; reason: string };
  };
  assert.equal(runEval.visOk, true);
  assert.equal(runEval.visSecret, false);
  assert.equal(runEval.footerOk, true);
  assert.equal(runEval.footerSecret, false);
  assert.deepEqual(Array.from(runEval.toastLabels), ['+2 Coragem']);
  assert.equal(runEval.lockCheck.isLocked, true);
  assert.equal(runEval.lockCheck.reason, 'Falta Pilha');
});

test('16. Compound hotspot conditions (ALL/ANY), dynamic visibility, revisitation via conditionalTargets, and preserved state', () => {
  const proj: VNProject = {
    ...generateProjectTemplate(),
    id: 'test_hotspots_revisit',
    items: [
      { id: 'it_chave', name: 'Chave', description: 'Chave', icon: 'Key', category: 'key', lifecycle: 'permanent' },
      { id: 'it_passe', name: 'Passe', description: 'Passe', icon: 'FileText', category: 'document', lifecycle: 'disposable' },
    ],
    variables: [
      { id: 'v_conf', key: 'confianca', name: 'Confiança', initialValue: 0, visibleToPlayer: true },
    ],
    scenes: [
      {
        id: 's_hub',
        title: 'Hub PAC',
        mode: 'point_and_click',
        background: 'mansion',
        dialogues: [],
        choices: [],
        hotspots: [
          {
            id: 'hs_hidden_all',
            title: 'Cofre (ALL)',
            x: 20,
            y: 20,
            actionType: 'inspect_dialogue',
            conditionLogic: 'all',
            requiredItemId: 'it_chave',
            requiredHotspotIds: ['hs_pista'],
            conditions: [{ variableKey: 'confianca', operator: '>=', value: 2 }],
          },
          {
            id: 'hs_shown_any',
            title: 'Porta (ANY)',
            x: 70,
            y: 50,
            actionType: 'change_scene',
            targetSceneId: 's_normal',
            conditionLogic: 'any',
            requiredItemId: 'it_chave',
            conditions: [{ variableKey: 'confianca', operator: '>=', value: 3 }],
            showWhenLocked: true,
            conditionFailedMessage: 'Consiga a chave ou confiança >= 3',
            conditionalTargets: [
              { id: 'ct_secret', targetSceneId: 's_secreta', requiredItemId: 'it_passe', requiredHotspotIds: ['hs_pista'] },
              { id: 'ct_alt', targetSceneId: 's_alt', condition: { variableKey: 'confianca', operator: '>=', value: 5 } },
            ],
          },
        ],
      },
      { id: 's_normal', title: 'Normal', background: 'mansion', dialogues: [], choices: [], isEnding: true, endingId: 'final_1' },
      { id: 's_alt', title: 'Alternativa', background: 'mansion', dialogues: [], choices: [], isEnding: true, endingId: 'final_1' },
      { id: 's_secreta', title: 'Secreta', background: 'mansion', dialogues: [], choices: [], isEnding: true, endingId: 'final_1' },
    ],
  };

  const hsAll = proj.scenes[0].hotspots![0];
  const hsAny = proj.scenes[0].hotspots![1];

  // Hidden by default when locked
  const s1 = evaluateHotspotState(hsAll, { confianca: 0 }, [], [], proj.items);
  assert.equal(s1.isLocked, true);
  assert.equal(s1.visible, false);

  // ALL passes only when item + hotspot + variable all match
  assert.equal(evaluateHotspotState(hsAll, { confianca: 2 }, ['it_chave'], [], proj.items).isLocked, true);
  assert.equal(evaluateHotspotState(hsAll, { confianca: 2 }, ['it_chave'], ['hs_pista'], proj.items).isLocked, false);

  // ANY shows locked tooltip when showWhenLocked=true, unlocks with either requirement
  const anyLocked = evaluateHotspotState(hsAny, { confianca: 0 }, [], [], proj.items);
  assert.equal(anyLocked.visible, true);
  assert.equal(anyLocked.isLocked, true);
  assert.equal(anyLocked.reason, 'Consiga a chave ou confiança >= 3');

  // Dynamic revisitation resolves conditionalTargets by deterministic priority
  assert.equal(resolveConditionalTarget(hsAny.conditionalTargets, hsAny.targetSceneId, { confianca: 0 }, ['it_chave'], []).targetSceneId, 's_normal');
  assert.equal(resolveConditionalTarget(hsAny.conditionalTargets, hsAny.targetSceneId, { confianca: 5 }, ['it_chave'], []).targetSceneId, 's_alt');
  assert.equal(resolveConditionalTarget(hsAny.conditionalTargets, hsAny.targetSceneId, { confianca: 5 }, ['it_chave', 'it_passe'], ['hs_pista']).targetSceneId, 's_secreta');

  // Hotspot execution consumes only when configured and preserves triggeredHotspots
  const hsOut = applyHotspotEffects(
    { ...hsAny, consumedOnce: true, consumeRequiredItem: true, itemRemovals: ['it_passe'] },
    { confianca: 5 },
    ['it_chave', 'it_passe'],
    ['hs_pista'],
    proj.variables,
    proj.items
  );
  assert.equal(hsOut.blocked, false);
  assert.deepEqual(hsOut.inventory, []);
  assert.ok(hsOut.triggeredHotspots.includes('hs_pista'));
  assert.ok(hsOut.triggeredHotspots.includes('hs_shown_any'));
  // Note: because hsOut removed it_passe before target resolution, target falls back to s_alt (post-effect state!)
  assert.equal(hsOut.resolvedTargetSceneId, 's_alt');
  assert.equal(evaluateCompoundConditions({ requiredItemIds: ['it_chave', 'it_passe'], conditionLogic: 'any' }, {}, ['it_passe']).passed, true);
});

test('17. Item lifecycle (permanent/disposable), selective crafting (A+B and B+A), choice consumption, and spoiler-free metadata', () => {
  const catalog = [
    { id: 'tool_martelo', name: 'Martelo', description: 'Ferramenta', icon: 'Wrench', category: 'tool' as const, lifecycle: 'permanent' as const },
    { id: 'mat_prego', name: 'Prego', description: 'Descartável', icon: 'Pin', category: 'consumable' as const, lifecycle: 'disposable' as const, usable: true, variableEffectsOnUse: { progresso: 1 } },
    { id: 'res_caixa', name: 'Caixa', description: 'Montada', icon: 'Box', category: 'key' as const, lifecycle: 'permanent' as const },
    { id: 'legacy_a', name: 'A', description: 'A', icon: 'Box', category: 'clue' as const },
    { id: 'legacy_b', name: 'B', description: 'B', icon: 'Box', category: 'clue' as const },
    { id: 'legacy_c', name: 'C', description: 'C', icon: 'Box', category: 'clue' as const },
  ];
  const recipes = [
    { id: 'r_sel', itemAId: 'tool_martelo', itemBId: 'mat_prego', resultItemId: 'res_caixa', consumeItemA: false, consumeItemB: true, consumeIngredients: true },
    { id: 'r_leg', itemAId: 'legacy_a', itemBId: 'legacy_b', resultItemId: 'legacy_c', consumeIngredients: true },
  ];

  assert.equal(getItemLifecycle(catalog[0]), 'permanent');
  assert.equal(getItemLifecycle(catalog[1]), 'disposable');
  assert.equal(itemHasAnyRecipe('tool_martelo', recipes), true);
  assert.equal(itemHasAnyRecipe('res_caixa', recipes), false);

  // Disposable item vanishes when used even if consumeOnUse was omitted
  const useRes = applyUseItem(catalog[1], { progresso: 0 }, ['tool_martelo', 'mat_prego']);
  assert.equal(useRes.variables.progresso, 1);
  assert.deepEqual(useRes.inventory, ['tool_martelo']);

  // Selective crafting preserves permanent tool and removes disposable material in BOTH orders
  const fus1 = applyCombineItems(recipes, catalog, 'tool_martelo', 'mat_prego', ['tool_martelo', 'mat_prego']);
  assert.equal(fus1.fused, true);
  assert.deepEqual(fus1.inventory, ['tool_martelo', 'res_caixa']);
  assert.deepEqual(fus1.consumedItems, ['mat_prego']);

  const fus2 = applyCombineItems(recipes, catalog, 'mat_prego', 'tool_martelo', ['tool_martelo', 'mat_prego']);
  assert.equal(fus2.fused, true);
  assert.deepEqual(fus2.inventory, ['tool_martelo', 'res_caixa']);
  assert.deepEqual(fus2.consumedItems, ['mat_prego']);

  // Legacy consumeIngredients still removes both ingredients when individual flags are absent
  const fusLeg = applyCombineItems(recipes, catalog, 'legacy_a', 'legacy_b', ['legacy_a', 'legacy_b']);
  assert.equal(fusLeg.fused, true);
  assert.deepEqual(fusLeg.inventory, ['legacy_c']);

  // Choice consumeRequiredItem removes required item cleanly
  const chOut = applyChoiceEffects(
    { id: 'c1', text: 'Entregar', targetSceneId: 's2', requiredItemId: 'mat_prego', consumeRequiredItem: true },
    {},
    ['tool_martelo', 'mat_prego']
  );
  assert.deepEqual(chOut.inventory, ['tool_martelo']);
  assert.deepEqual(chOut.removedItems, ['mat_prego']);
});

test('18. PAC scene states (no forced generic copy), once/intro dialogue suppression, and dynamic FX persistence/duration/reset', () => {
  const scene = {
    id: 'pac_1',
    title: 'Salão',
    mode: 'point_and_click' as const,
    background: 'mansion',
    weatherEffect: 'rain' as const,
    lighting: 'warm' as const,
    customLayers: [{ id: 'layer_fog', name: 'Névoa', type: 'image' as const, url: 'fog.png', opacity: 0.5, enabled: false }],
    pacStates: {
      introMessage: 'Bem-vindo ao salão.',
      completedMessage: 'Nada mais a investigar aqui.',
      hideGenericPrompts: true,
    },
    hotspots: [
      { id: 'hs_1', title: 'Pista', x: 50, y: 50, actionType: 'collect_item' as const, consumedOnce: true },
    ],
    dialogues: [
      { id: 'd_intro', speaker: 'Arthur', text: 'Primeira visita.', role: 'intro' as const },
      { id: 'd_once', speaker: 'Arthur', text: 'Só aparece uma vez.', once: true },
      { id: 'd_std', speaker: 'Arthur', text: 'Sempre visível.' },
    ],
    choices: [],
  };

  // First visit shows introMessage, revisit with hideGenericPrompts yields no forced generic text
  const st1 = resolvePacSceneStatus(scene, {}, [], [], []);
  assert.equal(st1.activeMessage, 'Bem-vindo ao salão.');
  const st2 = resolvePacSceneStatus(scene, {}, [], [], ['pac_1']);
  assert.equal(st2.activeMessage, undefined);
  assert.equal(st2.messageKind, 'none');
  const stDone = resolvePacSceneStatus(scene, {}, [], ['hs_1'], ['pac_1']);
  assert.equal(stDone.activeMessage, 'Nada mais a investigar aqui.');
  assert.equal(stDone.messageKind, 'completed');

  // once & intro suppression on revisit
  assert.equal(shouldDisplayDialogue(scene.dialogues[0], {}, [], [], ['d_intro'], { isRevisit: true, repeatIntroOnRevisit: false }), false);
  assert.equal(shouldDisplayDialogue(scene.dialogues[0], {}, [], [], ['d_intro'], { isRevisit: true, repeatIntroOnRevisit: true }), true);
  assert.equal(shouldDisplayDialogue(scene.dialogues[1], {}, [], [], ['d_once']), false);
  assert.equal(findNextDisplayableDialogueIndex(scene, 0, {}, [], [], ['d_intro', 'd_once'], ['pac_1']), 2);

  // FX directive apply, layer toggle, duration expiry, and reset
  const fx1 = resolveFxState(
    scene,
    undefined,
    { lighting: 'crimson', weatherEffect: 'embers', layerOps: [{ layerId: 'layer_fog', action: 'show' }, { layerId: 'layer_fog', action: 'set_opacity', opacity: 0.9 }], persistence: 'global', durationMs: 500 },
    1000
  );
  const effActive = resolveEffectiveSceneFx(scene, fx1, 1200);
  assert.equal(effActive.lighting, 'crimson');
  assert.equal(effActive.weatherEffect, 'embers');
  assert.equal(effActive.layers[0].enabled, true);
  assert.equal(effActive.layers[0].opacity, 0.9);

  const effExpired = resolveEffectiveSceneFx(scene, fx1, 1600);
  assert.equal(effExpired.lighting, 'warm');
  assert.equal(effExpired.weatherEffect, 'rain');
  assert.equal(effExpired.layers[0].enabled, false);

  const fxReset = resolveFxState(scene, fx1, { resetFx: true }, 1200);
  assert.equal(fxReset, undefined);
});

test('19. Validator catches premature item consumption risk, Story SDK schema validates expanded-mechanics example, and Simulator traverses conditionalTargets', () => {
  const sdkFiles = buildStorySdkFiles();
  const expanded = JSON.parse(sdkFiles['examples/expanded-mechanics.example.json']) as VNProject;
  assert.equal(validateAgainstJsonSchema2020_12(expanded).length, 0);
  const sdkReport = validateProjectStrict(expanded, { assetLibrary: createDefaultAssetLibrary() });
  assert.equal(sdkReport.summary.errors, 0);

  // Simulate expanded example: verifies dynamic PAC hotspot route + conditional target
  const simExpanded = simulateProjectRoutes(expanded);
  assert.ok(simExpanded.reachableSceneIds.includes('cena_galeria_normal'));
  assert.ok(simExpanded.reachableEndings.some((e) => e.endingId === 'end_exp_normal'));

  // Premature item consumption risk warning when single-source item is consumed and required elsewhere
  const riskProj: VNProject = {
    ...generateProjectTemplate(),
    id: 'test_premature_consume',
    items: [{ id: 'it_token', name: 'Ficha', description: 'Ficha', icon: 'Key', category: 'key', lifecycle: 'disposable' }],
    scenes: [
      {
        id: 's1',
        title: 'S1',
        background: 'mansion',
        dialogues: [{ id: 'd1', speaker: 'N', text: 'Toma.', itemRewardId: 'it_token' }],
        choices: [
          { id: 'c_consume', text: 'Gastar', targetSceneId: 's2', requiredItemId: 'it_token', consumeRequiredItem: true },
        ],
      },
      {
        id: 's2',
        title: 'S2',
        background: 'mansion',
        dialogues: [],
        choices: [
          { id: 'c_need_again', text: 'Usar de novo', targetSceneId: 's_end', requiredItemId: 'it_token' },
        ],
      },
      { id: 's_end', title: 'Fim', background: 'mansion', dialogues: [], choices: [], isEnding: true, endingId: 'final_1' },
    ],
  };
  const riskReport = validateProjectStrict(riskProj, { assetLibrary: createDefaultAssetLibrary() });
  assert.ok(riskReport.issues.some((i) => i.code === 'PREMATURE_ITEM_CONSUMPTION_RISK'));
});

test('20. Exported HTML runtime mirrors expanded mechanics parity with zero recipe-partner spoilers', async () => {
  const sdkFiles = buildStorySdkFiles();
  const expanded = JSON.parse(sdkFiles['examples/expanded-mechanics.example.json']) as VNProject;
  const html = generateStandaloneGameHtml(expanded, 'generic', {
    assetLibrary: createDefaultAssetLibrary(),
  });

  // Spoiler-free check: hasRecipePair must NOT exist in exported player runtime
  assert.equal(html.includes('function hasRecipePair'), false);
  assert.ok(html.includes('id="lighting-overlay"'));
  assert.ok(html.includes('id="backpack-category-filters"'));
  assert.ok(html.includes('function evalHotspotState(h)'));
  assert.ok(html.includes('function resolveConditionalTarget('));
  assert.ok(html.includes('function resolvePacSceneStatus('));
  assert.ok(html.includes('function resolveFxState('));
  assert.ok(html.includes('function shouldConsumeRecipeIngredient('));

  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>\s*<\/body>/);
  assert.ok(scriptMatch && scriptMatch[1]);
  const scriptCode = scriptMatch[1];
  assert.doesNotThrow(() => new Function(scriptCode));

  const vm = await import('node:vm');
  const sandbox: Record<string, unknown> = {};
  const initSliceEnd = scriptCode.indexOf('function updateRollbackButton()');
  assert.ok(initSliceEnd > 0);
  vm.runInNewContext(scriptCode.slice(0, initSliceEnd), sandbox);

  const vmOut = vm.runInNewContext(
    `variables = { alerta: 0 };
     inventory = ['item_gazua', 'item_oleo'];
     triggeredHotspots = [];
     completedDialogueIds = ['d_exp_intro'];
     visitedSceneIds = ['cena_salao'];
     const sc = PROJECT.scenes[0];
     const hsPortao = sc.hotspots[1];
     const lockedState = evalHotspotState(hsPortao);
     const pacMsgPending = resolvePacSceneStatus(sc).activeMessage;
     const unlockedState = (triggeredHotspots = ['hs_bancada'], inventory = ['item_gazua', 'item_chave_mestra'], evalHotspotState(hsPortao));
     const fx = resolveFxState(sc, null, { lighting: 'crimson', weatherEffect: 'embers', persistence: 'scene', durationMs: 500 }, 1000);
     const effLive = resolveEffectiveSceneFx(sc, fx, 1200);
     const effExp = resolveEffectiveSceneFx(sc, fx, 1700);
     ({
       lockedVisible: lockedState.visible,
       lockedFlag: lockedState.isLocked,
       unlockedTarget: unlockedState.resolvedTargetSceneId,
       consumeA: shouldConsumeRecipeIngredient(PROJECT.itemRecipes[0], 'A'),
       consumeB: shouldConsumeRecipeIngredient(PROJECT.itemRecipes[0], 'B'),
       introSuppressed: shouldShowDialogue(sc.dialogues[0], sc),
       pacMsgPending: pacMsgPending,
       pacMsgAfterComplete: resolvePacSceneStatus(sc).activeMessage,
       fxLiveLight: effLive.lighting,
       fxExpLight: effExp.lighting
     })`,
    sandbox
  ) as {
    lockedVisible: boolean;
    lockedFlag: boolean;
    unlockedTarget: string;
    consumeA: boolean;
    consumeB: boolean;
    introSuppressed: boolean;
    pacMsgPending: string;
    pacMsgAfterComplete: string;
    fxLiveLight: string;
    fxExpLight: string;
  };

  assert.equal(vmOut.lockedVisible, true);
  assert.equal(vmOut.lockedFlag, true);
  assert.equal(vmOut.unlockedTarget, 'cena_galeria_secreta');
  assert.equal(vmOut.consumeA, false);
  assert.equal(vmOut.consumeB, true);
  assert.equal(vmOut.introSuppressed, false);
  assert.equal(vmOut.pacMsgPending, 'Ainda há pontos para investigar neste salão.');
  assert.equal(vmOut.pacMsgAfterComplete, 'Todas as pistas do salão foram recolhidas.');
  assert.equal(vmOut.fxLiveLight, 'crimson');
  assert.equal(vmOut.fxExpLight, 'warm');
});

function createInMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => {
      map.set(k, String(v));
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => map.clear(),
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    get length() {
      return map.size;
    },
    _dump: () => Object.fromEntries(map.entries()),
  };
}

test('21. Multi-slot saves (6 manual + independent autosave), full snapshot integrity, project isolation, and metadata helpers', () => {
  const origLs = (globalThis as any).localStorage;
  const mockLs = createInMemoryStorage();
  (globalThis as any).localStorage = mockLs;

  try {
    assert.equal(MANUAL_SAVE_SLOT_COUNT, 6);
    assert.equal(AUTOSAVE_SLOT_NUMBER, 0);
    assert.equal(formatPlayTime(0), '00:00');
    assert.equal(formatPlayTime(125), '02:05');
    assert.equal(formatPlayTime(3723), '1h 02m 03s');

    // Large data URI thumbnails must NOT bloat localStorage saves
    const hugeDataUri = 'data:image/png;base64,' + 'A'.repeat(4000);
    assert.equal(sanitizeSaveThumbnail(hugeDataUri), undefined);
    assert.equal(sanitizeSaveThumbnail('mansion'), 'mansion');

    // Save 6 independent manual slots for Campaign A
    for (let s = 1; s <= 6; s++) {
      const res = saveGameSlot({
        id: `save_a_${s}`,
        slotNumber: s,
        projectId: 'proj_campaign_a',
        projectTitle: 'Campanha A',
        timestamp: 1700000000000 + s * 60000,
        sceneId: `cena_${s}`,
        sceneTitle: `Capítulo ${s}`,
        dialogueIndex: s,
        variables: { coragem: s * 2, segredo_interno: 99 },
        inventory: s >= 3 ? ['item_gazua', 'item_chave_mestra'] : ['item_lanterna'],
        triggeredHotspots: s >= 2 ? ['hs_porta', 'hs_cofre'] : [],
        completedDialogueIds: ['d_intro'],
        visitedSceneIds: ['cena_1', `cena_${s}`],
        activeFx: { lighting: 'crimson', weatherEffect: 'rain', persistence: 'global' },
        activeObservation: s === 4 ? { title: 'Quadro', speaker: 'Arthur', text: 'Há uma marca atrás.', targetSceneId: 'cena_5' } : null,
        pacDialogueDismissed: s === 4,
        difficulty: s % 2 === 0 ? 'hard' : 'easy',
        history: [{ speaker: 'Arthur', text: `Fala ${s}` }],
        playTimeSeconds: s * 300,
        thumbnail: s === 5 ? hugeDataUri : 'mansion',
      });
      assert.equal(res.ok, true);
    }

    // Independent autosave slot 0 must NOT overwrite any manual slot 1..6
    const autoRes = saveAutosave({
      id: 'auto_a',
      projectId: 'proj_campaign_a',
      projectTitle: 'Campanha A',
      timestamp: 1700009000000,
      sceneId: 'cena_auto',
      sceneTitle: 'Salão Revisita',
      dialogueIndex: 2,
      variables: { coragem: 42 },
      inventory: ['item_chave_mestra'],
      triggeredHotspots: ['hs_bancada'],
      completedDialogueIds: ['d_intro', 'd_revisit'],
      visitedSceneIds: ['cena_1', 'cena_auto'],
      activeFx: { lighting: 'noir', persistence: 'global' },
      history: [{ speaker: 'Narrador', text: 'Autosave snapshot' }],
      playTimeSeconds: 950,
      thumbnail: 'library',
    });
    assert.equal(autoRes.ok, true);

    const allA = getSaveSlots('proj_campaign_a');
    assert.equal(allA.length, 7); // 1 autosave + 6 manual slots
    const autoSlot = getAutosaveSlot('proj_campaign_a');
    assert.ok(autoSlot);
    assert.equal(autoSlot.saveType, 'auto');
    assert.equal(autoSlot.slotNumber, 0);
    assert.equal(autoSlot.playTimeSeconds, 950);

    // Check full integrity on slot 4 (PAC observation, crafting item, FX, revisitation)
    const slot4 = allA.find((s) => s.slotNumber === 4)!;
    assert.equal(slot4.saveType, 'manual');
    assert.equal(slot4.variables.coragem, 8);
    assert.deepEqual(slot4.inventory, ['item_gazua', 'item_chave_mestra']);
    assert.deepEqual(slot4.triggeredHotspots, ['hs_porta', 'hs_cofre']);
    assert.deepEqual(slot4.completedDialogueIds, ['d_intro']);
    assert.equal(slot4.activeFx?.lighting, 'crimson');
    assert.equal(slot4.activeFx?.persistence, 'global');
    assert.equal(slot4.activeObservation?.targetSceneId, 'cena_5');
    assert.equal(slot4.pacDialogueDismissed, true);
    assert.equal(slot4.difficulty, 'hard');
    assert.equal(slot4.playTimeSeconds, 1200);

    // Slot 5 stripped huge data URI thumbnail
    const slot5 = allA.find((s) => s.slotNumber === 5)!;
    assert.equal(slot5.thumbnail, undefined);

    // Overwrite slot 2 independently — all other manual slots & autosave stay intact
    saveGameSlot({
      ...slot4,
      id: 'save_a_2_overwrite',
      slotNumber: 2,
      sceneTitle: 'Capítulo 2 (Revisado)',
      playTimeSeconds: 1800,
    });
    assert.equal(getSaveSlots('proj_campaign_a').find((s) => s.slotNumber === 2)?.sceneTitle, 'Capítulo 2 (Revisado)');
    assert.equal(getSaveSlots('proj_campaign_a').find((s) => s.slotNumber === 3)?.sceneTitle, 'Capítulo 3');
    assert.equal(getAutosaveSlot('proj_campaign_a')?.sceneTitle, 'Salão Revisita');

    // Delete single slot 6 — manual 1..5 and autosave stay intact
    const delRes = deleteSaveSlot('proj_campaign_a', 6);
    assert.equal(delRes.ok, true);
    assert.equal(getSaveSlots('proj_campaign_a').length, 6);
    assert.equal(getSaveSlots('proj_campaign_a').find((s) => s.slotNumber === 6), undefined);

    // Project isolation: Campaign B sees zero saves from Campaign A
    assert.equal(getSaveSlots('proj_campaign_b').length, 0);
    saveGameSlot({
      id: 'save_b_1',
      slotNumber: 1,
      projectId: 'proj_campaign_b',
      projectTitle: 'Campanha B',
      timestamp: 1700010000000,
      sceneId: 'b_start',
      sceneTitle: 'Café Inicial',
      dialogueIndex: 0,
      variables: { simpatia: 3 },
      history: [],
      playTimeSeconds: 45,
    });
    assert.equal(getSaveSlots('proj_campaign_a').find((s) => s.slotNumber === 1)?.sceneTitle, 'Capítulo 1');
    assert.equal(getSaveSlots('proj_campaign_b').find((s) => s.slotNumber === 1)?.sceneTitle, 'Café Inicial');
  } finally {
    (globalThis as any).localStorage = origLs;
  }
});

test('22. Legacy save migration, corrupt data resilience, and project deletion cleanup', () => {
  const origLs = (globalThis as any).localStorage;
  const mockLs = createInMemoryStorage();
  (globalThis as any).localStorage = mockLs;

  try {
    // Seed legacy per-slot keys (older HTML5 format without saveType, playTimeSeconds, completedDialogueIds, visitedSceneIds)
    mockLs.setItem(
      'vn_save_legacy_proj_slot_2',
      JSON.stringify({
        sceneId: 'old_scene_2',
        sceneTitle: 'Corredor Antigo',
        dialogueIndex: 3,
        variables: { coragem: 5, broken: 'ignore_me' },
        inventory: ['chave_velha'],
        timestamp: 1680000000000,
      })
    );
    mockLs.setItem(
      'vn_save_legacy_proj_autosave',
      JSON.stringify({
        sceneId: 'old_auto',
        sceneTitle: 'Auto Antigo',
        dialogueIndex: 1,
        variables: { pistas: 2 },
        timestamp: 1680005000000,
      })
    );
    // Corrupt slot should be skipped safely without throwing
    mockLs.setItem('vn_save_legacy_proj_slot_3', '{not valid json');

    const migrated = getSaveSlots('legacy_proj');
    assert.equal(migrated.length, 2);

    const autoM = migrated.find((s) => s.slotNumber === 0)!;
    assert.equal(autoM.saveType, 'auto');
    assert.equal(autoM.schemaVersion, CURRENT_SCHEMA_VERSION);
    assert.equal(autoM.sceneId, 'old_auto');
    assert.equal(autoM.playTimeSeconds, 0);

    const slot2M = migrated.find((s) => s.slotNumber === 2)!;
    assert.equal(slot2M.saveType, 'manual');
    assert.equal(slot2M.variables.coragem, 5);
    assert.equal('broken' in slot2M.variables, false);
    assert.deepEqual(slot2M.inventory, ['chave_velha']);
    assert.deepEqual(slot2M.completedDialogueIds, []);
    assert.deepEqual(slot2M.visitedSceneIds, []);

    // Malformed objects return null safely
    assert.equal(normalizeSaveState(null, 'legacy_proj'), null);
    assert.equal(normalizeSaveState({ sceneId: '' }, 'legacy_proj'), null);

    // Deleting project cleans both unified and legacy save keys
    deleteProject('legacy_proj');
    assert.equal(mockLs.getItem('vn_studio_saves_legacy_proj'), null);
    assert.equal(mockLs.getItem('vn_save_legacy_proj_slot_2'), null);
    assert.equal(mockLs.getItem('vn_save_legacy_proj_autosave'), null);
  } finally {
    (globalThis as any).localStorage = origLs;
  }
});

test('23. Story SDK schema, capabilities, and repair registry preserve settings.autosaveEnabled', () => {
  const tpl = generateProjectTemplate();
  assert.equal(tpl.settings.autosaveEnabled, true);
  assert.equal(validateAgainstJsonSchema2020_12(tpl).length, 0);

  const disabledAutosave: VNProject = {
    ...tpl,
    settings: { ...tpl.settings, autosaveEnabled: false },
  };
  assert.equal(validateAgainstJsonSchema2020_12(disabledAutosave).length, 0);
  const repaired = validateAndRepairVNProject(disabledAutosave).fixedProject;
  assert.equal(repaired.settings.autosaveEnabled, false);

  const caps = generateCapabilitiesManifest() as any;
  assert.equal(caps.runtimeSemantics.saveSystem.manualSlots, 6);
  assert.equal(caps.runtimeSemantics.saveSystem.independentAutosaveSlot, 0);
  assert.equal(caps.runtimeSemantics.saveSystem.autosaveConfigurableSetting, 'settings.autosaveEnabled');
  assert.equal(caps.runtimeSemantics.visualAppreciationMode.keepsBackgroundAndCharactersVisible, true);
  assert.equal(caps.runtimeSemantics.visualAppreciationMode.blocksAccidentalAdvanceAndAutoplay, true);
});

test('24. Exported HTML5 runtime parity for 6 manual slots, autosave, legacy migration, and HUD hide keeping characters visible', async () => {
  const proj: VNProject = {
    ...generateProjectTemplate(),
    id: 'export_save_test',
    settings: {
      ...generateProjectTemplate().settings,
      autosaveEnabled: true,
    },
  };
  const html = generateStandaloneGameHtml(proj, 'generic', {
    assetLibrary: createDefaultAssetLibrary(),
  });

  // Visual appreciation CSS must NOT hide #characters-stage or #stage-bg
  assert.ok(html.includes('.ui-hidden #hud-top-bar'));
  assert.ok(html.includes('.ui-hidden #stage-middle-region'));
  assert.ok(html.includes('.ui-hidden #inventory-footer'));
  assert.ok(html.includes('.ui-hidden #pac-hotspots-container'));
  assert.equal(html.includes('.ui-hidden #characters-stage'), false);
  assert.equal(html.includes('.ui-hidden #stage-bg'), false);
  assert.ok(html.includes('id="ui-restore-overlay"'));
  assert.ok(html.includes('id="btn-restore-ui"'));
  assert.ok(html.includes('id="btn-hide-ui"'));

  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>\s*<\/body>/);
  assert.ok(scriptMatch && scriptMatch[1]);
  const scriptCode = scriptMatch[1];
  assert.doesNotThrow(() => new Function(scriptCode));

  // Execute save/autosave/migration/hide-HUD functions inside node:vm
  const vm = await import('node:vm');
  const mockLs = createInMemoryStorage();
  const classSet = new Set<string>();
  const mockStage = {
    classList: {
      add: (c: string) => classSet.add(c),
      remove: (c: string) => classSet.delete(c),
      contains: (c: string) => classSet.has(c),
    },
  };
  const mockBtnContinue = { style: { display: 'none' } };
  const sandbox: Record<string, unknown> = {
    localStorage: mockLs,
    document: {
      getElementById: (id: string) => {
        if (id === 'vn-stage') return mockStage;
        if (id === 'btn-continue') return mockBtnContinue;
        return null;
      },
      hidden: false,
    },
    clearTimeout,
    setTimeout,
    setInterval,
    Date,
    Math,
    Object,
    Array,
    JSON,
    String,
    Number,
    Boolean,
    isFinite,
    console,
  };

  // Seed legacy save before initializing VM calls
  mockLs.setItem(
    'vn_save_export_save_test_slot_1',
    JSON.stringify({
      sceneId: 'cena_inicial',
      sceneTitle: 'Cena Legada',
      dialogueIndex: 0,
      variables: { afinidade: 7 },
      timestamp: 1690000000000,
    })
  );

  // Extract state declarations + save/UI helpers up to openSavesModal
  const stateStart = scriptCode.indexOf('// Global Runtime State');
  const helpersEnd = scriptCode.indexOf('function openMenuModal()');
  assert.ok(stateStart > 0 && helpersEnd > stateStart);
  const fullSetup =
    scriptCode.slice(0, scriptCode.indexOf('// Global Runtime State')) +
    scriptCode.slice(stateStart, helpersEnd);
  vm.runInNewContext(fullSetup, sandbox);

  const res = vm.runInNewContext(
    `variables = { afinidade: 11 };
     inventory = ['item_craft'];
     triggeredHotspots = ['hs_1'];
     completedDialogueIds = ['d_1'];
     visitedSceneIds = ['cena_inicial'];
     playTimeSeconds = 185;
     const migratedList = getAllSaves();
     const saveRes2 = saveSlotData(buildSaveSnapshot(2));
     const saveRes6 = saveSlotData(buildSaveSnapshot(6));
     triggerAutosave();
     setUiHidden(true);
     const hiddenWhileUiOff = isUiHidden;
     const dialBefore = dialogueIndex;
     handleDialogueClick();
     advanceDialogue();
     const dialAfterClickWhileHidden = dialogueIndex;
     setUiHidden(false);
     refreshContinueButton();
     ({
       migratedCount: migratedList.length,
       migratedTitle: migratedList[0].sceneTitle,
       migratedSaveType: migratedList[0].saveType,
       saveRes2Ok: saveRes2.ok,
       saveRes6Ok: saveRes6.ok,
       totalSavesAfterAuto: getAllSaves().length,
       autoPlayTime: getAllSaves().find(s => s.slotNumber === 0).playTimeSeconds,
       slot6Crafted: getAllSaves().find(s => s.slotNumber === 6).inventory[0],
       hiddenWhileUiOff: hiddenWhileUiOff,
       dialBefore: dialBefore,
       dialAfterClickWhileHidden: dialAfterClickWhileHidden,
       formattedTime: formatPlayTime(185),
       continueDisplay: document.getElementById('btn-continue').style.display
     })`,
    sandbox
  ) as {
    migratedCount: number;
    migratedTitle: string;
    migratedSaveType: string;
    saveRes2Ok: boolean;
    saveRes6Ok: boolean;
    totalSavesAfterAuto: number;
    autoPlayTime: number;
    slot6Crafted: string;
    hiddenWhileUiOff: boolean;
    dialBefore: number;
    dialAfterClickWhileHidden: number;
    formattedTime: string;
    continueDisplay: string;
  };

  assert.equal(res.migratedCount, 1);
  assert.equal(res.migratedTitle, 'Cena Legada');
  assert.equal(res.migratedSaveType, 'manual');
  assert.equal(res.saveRes2Ok, true);
  assert.equal(res.saveRes6Ok, true);
  assert.equal(res.totalSavesAfterAuto, 4); // migrated slot 1 + slot 2 + slot 6 + autosave slot 0
  assert.equal(res.autoPlayTime, 185);
  assert.equal(res.slot6Crafted, 'item_craft');
  assert.equal(res.hiddenWhileUiOff, true);
  assert.equal(res.dialAfterClickWhileHidden, res.dialBefore); // clicking/advancing blocked while hidden
  assert.equal(res.formattedTime, '03:05');
  assert.equal(res.continueDisplay, 'flex');
});

function createMinimalVmDomHarness() {
  const elements = new Map<string, any>();
  const intervals = new Map<number, { fn: () => void }>();
  const timeouts = new Map<number, { fn: () => void; ms: number }>();
  let nextTimerId = 1;

  function makeEl(id = '', tag = 'div'): any {
    const el: any = {
      id,
      tagName: tag.toUpperCase(),
      style: { display: 'block', opacity: '1' },
      className: '',
      classList: {
        _set: new Set<string>(),
        add(c: string) { this._set.add(c); },
        remove(c: string) { this._set.delete(c); },
        contains(c: string) { return this._set.has(c); },
      },
      children: [] as any[],
      _text: '',
      _innerHtml: '',
      _attrs: new Map<string, string>(),
      src: '',
      alt: '',
      disabled: false,
      onclick: null as any,
      scrollTop: 0,
      scrollHeight: 0,
      width: 1280,
      height: 720,
      offsetWidth: 1280,
      getContext() {
        return {
          clearRect() {},
          beginPath() {},
          moveTo() {},
          lineTo() {},
          stroke() {},
          fill() {},
          arc() {},
          fillRect() {},
          createRadialGradient() { return { addColorStop() {} }; },
        };
      },
      appendChild(child: any) { this.children.push(child); return child; },
      setAttribute(k: string, v: string) { this._attrs.set(k, v); if (k === 'src') this.src = v; },
      getAttribute(k: string) { return this._attrs.get(k) ?? (k === 'src' ? this.src : null); },
      get textContent() { return this._text; },
      set textContent(v: string) { this._text = String(v ?? ''); },
      // Simulate Chromium/Electron collapsing trailing whitespace when mutating innerText
      get innerText() { return this._text.replace(/[ \t]+$/g, ''); },
      set innerText(v: string) { this._text = String(v ?? '').replace(/[ \t]+$/g, ''); },
      get innerHTML() { return this._innerHtml; },
      set innerHTML(v: string) { this._innerHtml = String(v ?? ''); this.children = []; },
    };
    return el;
  }

  const getEl = (id: string) => {
    if (!elements.has(id)) elements.set(id, makeEl(id));
    return elements.get(id)!;
  };

  const storage = new Map<string, string>();
  const sandbox: any = {
    console,
    Math,
    Date,
    JSON,
    Object,
    Array,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    setTimeout(fn: () => void, ms = 0) {
      const id = nextTimerId++;
      timeouts.set(id, { fn, ms });
      return id;
    },
    clearTimeout(id: number) { timeouts.delete(id); },
    setInterval(fn: () => void) {
      const id = nextTimerId++;
      intervals.set(id, { fn });
      return id;
    },
    clearInterval(id: number) { intervals.delete(id); },
    localStorage: {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, String(v)),
      removeItem: (k: string) => storage.delete(k),
      key: (i: number) => Array.from(storage.keys())[i] ?? null,
      get length() { return storage.size; },
    },
    document: {
      hidden: false,
      body: makeEl('body', 'body'),
      getElementById: (id: string) => getEl(id),
      createElement: (tag: string) => makeEl('', tag),
      querySelectorAll: () => [],
    },
    window: null as any,
  };
  sandbox.window = sandbox;
  sandbox.addEventListener = () => {};
  return { vm, sandbox, getEl, intervals, timeouts };
}

test('25. Desktop/standalone typewriter preserves spaces, accents, emojis and intentional newlines mid-typing and after skip', () => {
  const sampleText = 'Olá, coração!\nVocê está pronto para Xylos? ✨';
  const proj: VNProject = {
    ...JSON.parse(JSON.stringify(SAMPLE_PROJECT_VESPER)),
    id: 'test_typewriter_spaces',
    scenes: [
      {
        id: 's1',
        title: 'Teste Texto',
        background: 'mansion',
        dialogues: [{ id: 'd1', speaker: 'Guia', text: sampleText }],
        choices: [],
      },
    ],
  };

  const html = generateStandaloneGameHtml(proj, 'desktop');
  assert.match(html, /\.dialogue-text\s*\{[^}]*white-space:\s*pre-wrap;/);
  assert.match(html, /\.nvl-line\s*\{[^}]*white-space:\s*pre-wrap;/);
  assert.match(html, /#nvl-active-span\s*\{\s*white-space:\s*pre-wrap;\s*\}/);

  const scriptMatch = html.match(/<script>\s*([\s\S]*?)<\/script>\s*<\/body>/);
  assert.ok(scriptMatch, 'Expected inline game script');

  const { vm, sandbox, getEl, intervals } = createMinimalVmDomHarness();
  vm.createContext(sandbox);
  vm.runInContext(scriptMatch[1], sandbox);

  vm.runInContext('currentSceneId = "s1"; dialogueIndex = 0; renderDialogue();', sandbox);
  const contentEl = getEl('dialogue-content');

  // Tick through first 16 characters including spaces, accents and '\n'
  const tickOnce = () => {
    const active = Array.from(intervals.values())[0];
    if (active) active.fn();
  };
  for (let i = 0; i < 16; i++) tickOnce();
  const midTyping = contentEl.textContent;
  assert.equal(midTyping, Array.from(sampleText).slice(0, 16).join(''));
  assert.ok(midTyping.includes(' '), 'Spaces must survive mid-typing');
  assert.ok(midTyping.includes('\n'), 'Intentional newline must survive mid-typing');
  assert.ok(midTyping.includes('á') && midTyping.includes('çã'), 'Portuguese accents must survive mid-typing');

  // Skip typing mid-sentence and verify exact text preservation
  vm.runInContext('handleDialogueClick();', sandbox);
  assert.equal(contentEl.textContent, sampleText);
  assert.equal(vm.runInContext('isTyping', sandbox), false);

  // Also test full natural completion without skipping
  vm.runInContext('renderDialogue();', sandbox);
  const totalCodePoints = Array.from(sampleText).length;
  for (let i = 0; i < totalCodePoints + 2; i++) tickOnce();
  assert.equal(contentEl.textContent, sampleText);
  assert.equal(vm.runInContext('isTyping', sandbox), false);
});

test('26. Desktop/standalone choices appear immediately after last line finishes or is skipped, with click-through guard', () => {
  const proj: VNProject = {
    ...JSON.parse(JSON.stringify(SAMPLE_PROJECT_VESPER)),
    id: 'test_choices_immediate',
    variables: [
      { id: 'v1', key: 'chave_ok', name: 'Acesso', initialValue: 0, visibleToPlayer: true },
    ],
    scenes: [
      {
        id: 's1',
        title: 'Escolha Imediata',
        background: 'mansion',
        dialogues: [
          { id: 'd1', speaker: 'A', text: 'Linha um.' },
          { id: 'd2', speaker: 'A', text: 'Última fala.' },
        ],
        choices: [
          { id: 'c_open', text: 'Seguir em frente', targetSceneId: 's2' },
          {
            id: 'c_hidden',
            text: 'Secreta oculta',
            targetSceneId: 's2',
            condition: { variableKey: 'chave_ok', operator: '>=', value: 1 },
          },
          {
            id: 'c_locked_vis',
            text: 'Porta trancada',
            targetSceneId: 's2',
            condition: { variableKey: 'chave_ok', operator: '>=', value: 1 },
            conditionFailedMessage: 'Requer acesso',
            showWhenLocked: true,
          },
        ],
      },
      {
        id: 's2',
        title: 'Cena 2',
        background: 'mansion',
        dialogues: [{ id: 'd3', speaker: 'A', text: 'Chegou!' }],
        choices: [],
      },
    ],
  };

  const html = generateStandaloneGameHtml(proj, 'desktop');
  const scriptMatch = html.match(/<script>\s*([\s\S]*?)<\/script>\s*<\/body>/);
  assert.ok(scriptMatch);

  const { vm, sandbox, getEl, intervals } = createMinimalVmDomHarness();
  vm.createContext(sandbox);
  vm.runInContext(scriptMatch[1], sandbox);

  const finishTypingNow = () => {
    for (let i = 0; i < 40; i++) {
      const active = Array.from(intervals.values())[0];
      if (!active) break;
      active.fn();
    }
  };

  // Start scene on first line: choices must NOT appear after line 1 finishes
  vm.runInContext('loadScene("s1", true);', sandbox);
  finishTypingNow();
  assert.equal(vm.runInContext('isChoicesOpen', sandbox), false);

  // Advance to last line and let typewriter finish naturally: choices MUST appear immediately without extra click
  vm.runInContext('handleDialogueClick();', sandbox);
  assert.equal(vm.runInContext('dialogueIndex', sandbox), 1);
  finishTypingNow();
  assert.equal(vm.runInContext('isChoicesOpen', sandbox), true);
  const choicesCont = getEl('choices-container');
  assert.equal(choicesCont.style.display, 'flex');
  assert.equal(choicesCont.children.length, 2); // c_open + c_locked_vis; c_hidden stays hidden
  assert.equal(choicesCont.children[0].disabled, false);
  assert.equal(choicesCont.children[1].disabled, true);

  // Reload and skip typing of the last line: choices appear immediately AND immediate click-through is blocked
  vm.runInContext('loadScene("s1", true);', sandbox);
  vm.runInContext('handleDialogueClick();', sandbox); // skip d1
  vm.runInContext('handleDialogueClick();', sandbox); // advance to d2 (typing starts)
  vm.runInContext('handleDialogueClick();', sandbox); // skip d2 -> reveals choices with click guard
  assert.equal(vm.runInContext('isChoicesOpen', sandbox), true);
  assert.equal(choicesCont.children.length, 2);
  choicesCont.children[0].onclick({ stopPropagation() {} });
  assert.equal(vm.runInContext('currentSceneId', sandbox), 's1', 'Accidental click-through must NOT pick a choice');

  // After guard window expires, clicking the choice transitions normally
  vm.runInContext('choicesRevealGuardUntil = Date.now() - 1;', sandbox);
  choicesCont.children[0].onclick({ stopPropagation() {} });
  assert.equal(vm.runInContext('currentSceneId', sandbox), 's2');
});

test('27. Offline SVG data URIs normalize cleanly and Electron exports bundle assets with security flags intact', async () => {
  const rawSvg = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect fill="#ff5500" width="100" height="100"/></svg>';
  const normalized = normalizeSvgDataUri(rawSvg);
  assert.ok(!normalized.includes('#ff5500'), 'Raw # must be percent-encoded to avoid fragment truncation');
  assert.ok(normalized.includes('%23ff5500'));
  assert.ok(!normalized.includes('"'), 'Raw quotes must be encoded');
  assert.ok(!normalized.includes('<svg'), 'Raw < must be encoded');

  // Already encoded mockup SVG must NOT be double-encoded
  const mockup = generateAssetMockupDataUrl('background', 'Sala Teste', 'bg_test');
  assert.equal(normalizeSvgDataUri(mockup), mockup);
  assert.equal(resolveItemGraphicUrl({ imageUrl: rawSvg }), normalized);

  const proj: VNProject = {
    ...JSON.parse(JSON.stringify(SAMPLE_PROJECT_VESPER)),
    id: 'test_svg_offline',
    title: 'Teste Offline SVG',
    titleScreen: {
      ...SAMPLE_PROJECT_VESPER.titleScreen,
      background: rawSvg,
    },
    items: [
      {
        id: 'item_svg',
        name: 'Relíquia Vetorial',
        description: 'Item em SVG bruto.',
        icon: 'Gem',
        imageUrl: rawSvg,
        category: 'collectible',
        usable: false,
      },
    ],
    scenes: [
      {
        id: 's1',
        title: 'Sala Vetorial',
        background: rawSvg,
        charactersOnStage: [
          {
            id: 'c1',
            characterId: 'hero',
            name: 'Herói',
            characterImage: mockup,
            position: 'center',
          },
        ],
        dialogues: [{ id: 'd1', speaker: 'Herói', text: 'Olhe os mockups offline!' }],
        choices: [],
      },
    ],
  };

  // Runtime resolveAssetUrl normalizes raw SVG data URIs AND strips leading '/' from fallback
  const html = generateStandaloneGameHtml(proj, 'desktop');
  const scriptMatch = html.match(/<script>\s*([\s\S]*?)<\/script>\s*<\/body>/);
  assert.ok(scriptMatch);
  const { vm, sandbox, getEl } = createMinimalVmDomHarness();
  vm.createContext(sandbox);
  vm.runInContext(scriptMatch[1], sandbox);
  const resolvedRaw = vm.runInContext(`resolveAssetUrl(${JSON.stringify(rawSvg)})`, sandbox);
  assert.equal(resolvedRaw, normalized);
  const resolvedFallback = vm.runInContext('resolveAssetUrl("")', sandbox);
  assert.equal(resolvedFallback.startsWith('/'), false, 'Fallback path must be relative for Electron file://');

  // Inspect item mounts an <img> DOM node using resolved SVG URI
  vm.runInContext('inventory = ["item_svg"]; inspectItem("item_svg");', sandbox);
  const iconEl = getEl('inspect-item-icon');
  assert.equal(iconEl.children.length, 1);
  assert.equal(iconEl.children[0].tagName, 'IMG');
  assert.equal(iconEl.children[0].src, normalized);

  // Local PC Electron export uses scaffold-electron/ (no double src/src/) and keeps security flags
  const pcBlob = await exportForLocalPc(proj);
  const pcZip = await JSZip.loadAsync(pcBlob);
  const pcMain = await pcZip.file('scaffold-electron/main.js')!.async('string');
  const pcPkg = JSON.parse(await pcZip.file('scaffold-electron/package.json')!.async('string'));
  assert.match(pcMain, /nodeIntegration:\s*false/);
  assert.match(pcMain, /contextIsolation:\s*true/);
  assert.match(pcMain, /webSecurity:\s*true/);
  assert.deepEqual(pcPkg.build.files, ['**/*']);
  assert.equal(pcZip.file('scaffold-electron/src/src/images/environments/vn_mystery_mansion_1793207565747.jpg'), null);

  // Steam Electron export keeps security flags and includes files: ['**/*']
  const steamBlob = await exportForSteamDesktop(proj);
  const steamZip = await JSZip.loadAsync(steamBlob);
  const steamMain = await steamZip.file('main.js')!.async('string');
  const steamPkg = JSON.parse(await steamZip.file('package.json')!.async('string'));
  assert.match(steamMain, /nodeIntegration:\s*false/);
  assert.match(steamMain, /contextIsolation:\s*true/);
  assert.match(steamMain, /webSecurity:\s*true/);
  assert.deepEqual(steamPkg.build.files, ['**/*']);
});

test('28. Item Use action confirms runtime application, hides Use for inspection/combination items, and preserves state when blocked', () => {
  const vars = [
    { id: 'v_hp', key: 'vida', name: 'Vida', initialValue: 10, min: 0, max: 10, visibleToPlayer: true },
  ];
  const inspectOnlyItem = {
    id: 'item_inspect',
    name: 'Pingente de Prata',
    description: 'Apenas para inspeção ou combinação.',
    icon: 'Gem',
    category: 'collectible' as const,
    usable: false,
  };
  const emptyUsableItem = {
    id: 'item_empty_usable',
    name: 'Peça Sem Efeito',
    description: 'Marcado usable mas sem efeito nem mensagem.',
    icon: 'Key',
    category: 'clue' as const,
    usable: true,
  };
  const potionItem = {
    id: 'item_potion',
    name: 'Poção de Vida',
    description: 'Recupera +3 de Vida.',
    icon: 'FlaskConical',
    category: 'consumable' as const,
    lifecycle: 'disposable' as const,
    usable: true,
    consumeOnUse: true,
    variableEffectsOnUse: { vida: 3 },
    useMessage: 'Item usado: +3 Vida!',
  };

  assert.equal(isItemActionableForUse(inspectOnlyItem), false);
  assert.equal(isItemActionableForUse(emptyUsableItem), false);
  assert.equal(isItemActionableForUse(potionItem), true);

  // Blocked: inspection-only
  const rInspect = applyUseItem(inspectOnlyItem, { vida: 5 }, ['item_inspect'], vars);
  assert.equal(rInspect.used, false);
  assert.equal(rInspect.blocked, true);
  assert.deepEqual(rInspect.inventory, ['item_inspect']);
  assert.equal(rInspect.variables.vida, 5);

  // Blocked: usable potion when Vida is already at max (10/10) — preserves item & state!
  const rBlockedMax = applyUseItem(potionItem, { vida: 10 }, ['item_potion'], vars);
  assert.equal(rBlockedMax.used, false);
  assert.equal(rBlockedMax.blocked, true);
  assert.match(rBlockedMax.message, /limite/i);
  assert.deepEqual(rBlockedMax.inventory, ['item_potion']);
  assert.equal(rBlockedMax.variables.vida, 10);

  // Allowed: potion when Vida is below max (5/10) — applies effect & consumes
  const rOk = applyUseItem(potionItem, { vida: 5 }, ['item_potion'], vars);
  assert.equal(rOk.used, true);
  assert.equal(rOk.variables.vida, 8);
  assert.deepEqual(rOk.inventory, []);
  assert.equal(rOk.message, 'Item usado: +3 Vida!');

  // Verify parity in exported standalone HTML/desktop runtime
  const proj: VNProject = {
    ...JSON.parse(JSON.stringify(SAMPLE_PROJECT_VESPER)),
    id: 'test_use_item_runtime',
    variables: vars,
    items: [inspectOnlyItem, emptyUsableItem, potionItem],
    scenes: [
      {
        id: 's1',
        title: 'Teste Uso',
        background: 'mansion',
        dialogues: [{ id: 'd1', speaker: 'A', text: 'Teste' }],
        choices: [],
      },
    ],
  };

  const html = generateStandaloneGameHtml(proj, 'desktop');
  const scriptMatch = html.match(/<script>\s*([\s\S]*?)<\/script>\s*<\/body>/);
  assert.ok(scriptMatch);
  const { vm, sandbox, getEl } = createMinimalVmDomHarness();
  vm.createContext(sandbox);
  vm.runInContext(scriptMatch[1], sandbox);

  // Inspection-only & empty-usable hide the Use button
  vm.runInContext('inventory = ["item_inspect", "item_empty_usable", "item_potion"];', sandbox);
  vm.runInContext('inspectItem("item_inspect");', sandbox);
  assert.equal(getEl('btn-use-item').style.display, 'none');
  vm.runInContext('inspectItem("item_empty_usable");', sandbox);
  assert.equal(getEl('btn-use-item').style.display, 'none');

  // Usable potion at max Vida shows button, blocks use with explanation, preserves item & Vida
  vm.runInContext('variables.vida = 10; inspectItem("item_potion");', sandbox);
  assert.equal(getEl('btn-use-item').style.display, 'inline-block');
  vm.runInContext('useSelectedItem();', sandbox);
  assert.equal(getEl('inspect-item-blocked-msg').style.display, 'block');
  assert.match(getEl('inspect-item-blocked-msg').textContent, /limite/i);
  assert.equal(vm.runInContext('inventory.includes("item_potion")', sandbox), true);
  assert.equal(vm.runInContext('variables.vida', sandbox), 10);

  // Usable potion below max applies effect, consumes item, clears block msg, confirms message
  vm.runInContext('variables.vida = 4; useSelectedItem();', sandbox);
  assert.equal(vm.runInContext('inventory.includes("item_potion")', sandbox), false);
  assert.equal(vm.runInContext('variables.vida', sandbox), 7);
  assert.equal(getEl('floating-toast').innerText, 'Item usado: +3 Vida!');
});



