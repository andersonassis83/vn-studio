import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';

import { CURRENT_SCHEMA_VERSION, ENGINE_VERSION, VNProject } from '../src/types/vn';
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
  getStoredProjects,
  importProjectFromJson,
} from '../src/utils/storage';
import {
  validateModularSelectionDependencies,
} from '../src/utils/modularIo';
import {
  applyVariableEffects,
  evaluateSceneChoices,
  evaluateVariableCondition,
  findNextDisplayableDialogueIndex,
  isVariableShownInFooter,
  isVariableVisibleToPlayer,
  resolveEndingForScene,
  shouldDisplayDialogue,
} from '../src/utils/storyUtils';
import {
  auditProjectPortability,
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


