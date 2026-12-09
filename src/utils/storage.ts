/**
 * Offline Persistence and JSON Import/Export for VN Studio
 */

import { VNProject, VNSaveState, VNValidationReport } from '../types/vn';
import { INITIAL_SAMPLE_PROJECTS } from '../data/sampleProjects';
import {
  validateAndRepairVNProject,
  computeProjectRepairDiff,
  ProjectRepairDiffItem,
} from './fallbackRegistry';
import { migrateVNProject } from './schemaMigration';
import { StrictValidationReport, validateProjectStrict } from './projectValidator';

const STORAGE_KEY_PROJECTS = 'vn_studio_projects_v2';
const STORAGE_KEY_UNLOCKED_ENDINGS = 'vn_studio_unlocked_endings_';
const STORAGE_KEY_SAVE_SLOTS = 'vn_studio_saves_';
const STORAGE_KEY_UNLOCKED_CGS = 'vn_studio_unlocked_cgs_';

export interface StorageOperationResult {
  ok: boolean;
  error?: string;
  quotaExceeded?: boolean;
}

function makeStorageError(err: unknown, fallbackMessage: string): StorageOperationResult {
  const isQuota =
    typeof err === 'object' &&
    err !== null &&
    ('name' in err
      ? (err as { name?: string }).name === 'QuotaExceededError' ||
        (err as { name?: string }).name === 'NS_ERROR_DOM_QUOTA_REACHED'
      : false);
  const msg = isQuota
    ? 'Limite de armazenamento local (localStorage) atingido. Exclua projetos ou mídias grandes para liberar espaço.'
    : `${fallbackMessage}${err instanceof Error && err.message ? `: ${err.message}` : ''}`;
  return {
    ok: false,
    error: msg,
    quotaExceeded: isQuota,
  };
}

export function getStoredProjects(): VNProject[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PROJECTS);
    if (!raw) {
      // Check if user had previous v1 data
      const oldRaw = localStorage.getItem('vn_studio_projects_v1');
      if (oldRaw) {
        try {
          const oldList: VNProject[] = JSON.parse(oldRaw);
          // Preserve custom projects, update sample projects
          const custom = oldList
            .filter(
              (p) => p.id !== 'projeto_mansao_vesper' && p.id !== 'projeto_cafe_destino'
            )
            .map((p) => validateAndRepairVNProject(migrateVNProject(p).project).fixedProject);
          const merged = [...INITIAL_SAMPLE_PROJECTS, ...custom];
          saveStoredProjects(merged);
          return merged;
        } catch {}
      }
      saveStoredProjects(INITIAL_SAMPLE_PROJECTS);
      return INITIAL_SAMPLE_PROJECTS;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      saveStoredProjects(INITIAL_SAMPLE_PROJECTS);
      return INITIAL_SAMPLE_PROJECTS;
    }
    if (parsed.length === 0) {
      return [];
    }
    const repaired = parsed.map(
      (p) => validateAndRepairVNProject(migrateVNProject(p).project).fixedProject
    );
    return repaired;
  } catch {
    return INITIAL_SAMPLE_PROJECTS;
  }
}

export function restoreSampleProjects(): VNProject[] {
  const existing = getStoredProjects();
  const existingIds = new Set(existing.map((p) => p.id));
  const merged = [
    ...existing,
    ...INITIAL_SAMPLE_PROJECTS.filter((s) => !existingIds.has(s.id)),
  ];
  saveStoredProjects(merged);
  return merged;
}

export function saveStoredProjects(projects: VNProject[]): StorageOperationResult {
  try {
    localStorage.setItem(STORAGE_KEY_PROJECTS, JSON.stringify(projects));
    return { ok: true };
  } catch (err) {
    console.error('Falha ao salvar projetos no localStorage:', err);
    return makeStorageError(err, 'Falha ao gravar projetos no navegador');
  }
}

export function getProjectById(id: string): VNProject | null {
  const projects = getStoredProjects();
  return projects.find((p) => p.id === id) || null;
}

export function hasProjectIdCollision(projectId: string): boolean {
  if (!projectId) return false;
  return getStoredProjects().some((p) => p.id === projectId);
}

export function saveOrUpdateProject(project: VNProject): StorageOperationResult {
  const projects = getStoredProjects();
  const index = projects.findIndex((p) => p.id === project.id);
  const updated = {
    ...project,
    updatedAt: Date.now(),
  };

  if (index >= 0) {
    projects[index] = updated;
  } else {
    projects.unshift(updated);
  }
  return saveStoredProjects(projects);
}

export function duplicateProject(projectId: string): VNProject | null {
  const original = getProjectById(projectId);
  if (!original) return null;

  const clone: VNProject = {
    ...JSON.parse(JSON.stringify(original)),
    id: `vn_proj_${Date.now()}`,
    title: `${original.title} (Cópia)`,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  const res = saveOrUpdateProject(clone);
  return res.ok ? clone : null;
}

export function deleteProject(projectId: string): boolean {
  const projects = getStoredProjects();
  const filtered = projects.filter((p) => p.id !== projectId);
  const res = saveStoredProjects(filtered);
  // Clear saves, unlocked endings, and unlocked CGs
  try {
    localStorage.removeItem(`${STORAGE_KEY_SAVE_SLOTS}${projectId}`);
    localStorage.removeItem(`${STORAGE_KEY_UNLOCKED_ENDINGS}${projectId}`);
    localStorage.removeItem(`${STORAGE_KEY_UNLOCKED_CGS}${projectId}`);
  } catch {
    // ignore storage cleanup failure
  }
  return res.ok;
}

// Download Project as .json file
export function exportProjectToJson(project: VNProject): void {
  const cleanJson = JSON.stringify(project, null, 2);
  const blob = new Blob([cleanJson], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const safeFilename = (project.title || 'jogo_vn')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .substring(0, 40);

  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeFilename}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export interface ProjectImportAnalysis {
  parseOk: boolean;
  syntaxError?: string;
  strictReport: StrictValidationReport | null;
  validationReport: VNValidationReport | null;
  repairDiff: ProjectRepairDiffItem[];
  collisionDetected: boolean;
  existingProjectTitle?: string;
  targetProjectTitle?: string;
  candidateProject: VNProject | null;
}

export interface ImportProjectOptions {
  collisionStrategy?: 'overwrite' | 'copy';
  applySafeRepairs?: boolean;
  repairBrokenChoiceTargets?: boolean;
  targetProjectId?: string;
}

export interface ImportProjectResult extends VNValidationReport {
  strictReport: StrictValidationReport | null;
  repairDiff: ProjectRepairDiffItem[];
  collisionDetected: boolean;
  existingProjectTitle?: string;
  replacedExistingProject: boolean;
  importedAsCopy: boolean;
  saved: boolean;
  storageResult: StorageOperationResult;
}

/**
 * Inspects and validates an incoming project JSON WITHOUT saving or mutating localStorage.
 * Computes exact schema issues, narrative validation errors, repair diffs, and ID collisions.
 */
export function analyzeProjectImportJson(
  jsonString: string,
  options?: { targetProjectId?: string }
): ProjectImportAnalysis {
  try {
    const raw = JSON.parse(jsonString);
    const migrated = migrateVNProject(raw);
    const strictReport = validateProjectStrict(migrated.project);
    const validationReport = validateAndRepairVNProject(migrated.project, {
      repairBrokenChoiceTargets: false,
    });
    const repairDiff = computeProjectRepairDiff(raw, validationReport.fixedProject);
    const targetProj = options?.targetProjectId
      ? getProjectById(options.targetProjectId)
      : null;
    const existing = targetProj
      ? null
      : getProjectById(validationReport.fixedProject.id);

    return {
      parseOk: true,
      strictReport,
      validationReport,
      repairDiff,
      collisionDetected: Boolean(existing),
      existingProjectTitle: existing?.title,
      targetProjectTitle: targetProj?.title,
      candidateProject: targetProj
        ? {
            ...validationReport.fixedProject,
            id: targetProj.id,
            createdAt: targetProj.createdAt,
          }
        : validationReport.fixedProject,
    };
  } catch (err) {
    return {
      parseOk: false,
      syntaxError: `Erro de sintaxe JSON: ${(err as Error).message}`,
      strictReport: null,
      validationReport: null,
      repairDiff: [],
      collisionDetected: false,
      candidateProject: null,
    };
  }
}

// Import JSON text or file
export function importProjectFromJson(
  jsonString: string,
  options?: ImportProjectOptions
): ImportProjectResult {
  try {
    const raw = JSON.parse(jsonString);
    const migrated = migrateVNProject(raw);
    const strictReport = validateProjectStrict(migrated.project);
    const report = validateAndRepairVNProject(migrated.project, {
      repairBrokenChoiceTargets: options?.repairBrokenChoiceTargets === true,
    });
    const repairDiff = computeProjectRepairDiff(raw, report.fixedProject);

    const targetProj = options?.targetProjectId
      ? getProjectById(options.targetProjectId)
      : null;
    const existing = targetProj ? null : getProjectById(report.fixedProject.id);
    const collisionDetected = Boolean(existing);
    const applySafeRepairs = options?.applySafeRepairs !== false;

    let projectToSave: VNProject | null = applySafeRepairs
      ? report.fixedProject
      : strictReport.valid
      ? (migrated.project as unknown as VNProject)
      : null;

    let replacedExistingProject = false;
    let importedAsCopy = false;

    if (projectToSave && targetProj) {
      projectToSave = {
        ...projectToSave,
        id: targetProj.id,
        createdAt: targetProj.createdAt,
        updatedAt: Date.now(),
      };
      replacedExistingProject = true;
    } else if (projectToSave && collisionDetected && options?.collisionStrategy === 'copy') {
      const existingIds = new Set(getStoredProjects().map((p) => p.id));
      let copyIdx = 1;
      let copyId = `${projectToSave.id}_copy_${copyIdx}`;
      while (existingIds.has(copyId)) {
        copyIdx++;
        copyId = `${projectToSave.id}_copy_${copyIdx}`;
      }
      projectToSave = {
        ...JSON.parse(JSON.stringify(projectToSave)),
        id: copyId,
        title: `${projectToSave.title} (Cópia)`,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      importedAsCopy = true;
    }

    let storageResult: StorageOperationResult = { ok: false, error: 'Projeto não gravado devido a erros bloqueantes.' };
    let saved = false;
    const errors = [...report.errors];

    if (projectToSave) {
      storageResult = saveOrUpdateProject(projectToSave);
      saved = storageResult.ok;
      if (!storageResult.ok && storageResult.error) {
        errors.push(storageResult.error);
      }
    }

    return {
      ...report,
      valid: errors.length === 0 && (applySafeRepairs ? true : strictReport.valid),
      errors,
      fixedProject: projectToSave || report.fixedProject,
      strictReport,
      repairDiff,
      collisionDetected,
      existingProjectTitle: existing?.title,
      replacedExistingProject,
      importedAsCopy,
      saved,
      storageResult,
    };
  } catch (err) {
    const syntaxMsg = `Erro de sintaxe JSON: ${(err as Error).message}`;
    return {
      valid: false,
      errors: [syntaxMsg],
      warnings: [],
      fallbacksApplied: [],
      fixedProject: null as unknown as VNProject,
      strictReport: null,
      repairDiff: [],
      collisionDetected: false,
      replacedExistingProject: false,
      importedAsCopy: false,
      saved: false,
      storageResult: { ok: false, error: syntaxMsg },
    };
  }
}

// Save Game Slots Management
export function getSaveSlots(projectId: string): VNSaveState[] {
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_SAVE_SLOTS}${projectId}`);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export function saveGameSlot(saveState: VNSaveState): StorageOperationResult {
  try {
    const slots = getSaveSlots(saveState.projectId);
    const existingIdx = slots.findIndex((s) => s.slotNumber === saveState.slotNumber);
    if (existingIdx >= 0) {
      slots[existingIdx] = saveState;
    } else {
      slots.push(saveState);
    }
    slots.sort((a, b) => a.slotNumber - b.slotNumber);
    localStorage.setItem(`${STORAGE_KEY_SAVE_SLOTS}${saveState.projectId}`, JSON.stringify(slots));
    return { ok: true };
  } catch (err) {
    console.error('Erro ao salvar slot do jogo:', err);
    return makeStorageError(err, 'Falha ao salvar o progresso do jogo');
  }
}

export function deleteSaveSlot(projectId: string, slotNumber: number): StorageOperationResult {
  try {
    const slots = getSaveSlots(projectId).filter((s) => s.slotNumber !== slotNumber);
    localStorage.setItem(`${STORAGE_KEY_SAVE_SLOTS}${projectId}`, JSON.stringify(slots));
    return { ok: true };
  } catch (err) {
    return makeStorageError(err, 'Falha ao apagar slot salvo');
  }
}

// Unlocked Endings Gallery
export function getUnlockedEndings(projectId: string): string[] {
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_UNLOCKED_ENDINGS}${projectId}`);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export function recordUnlockedEnding(projectId: string, endingId: string): StorageOperationResult {
  try {
    const current = getUnlockedEndings(projectId);
    if (!current.includes(endingId)) {
      current.push(endingId);
      localStorage.setItem(`${STORAGE_KEY_UNLOCKED_ENDINGS}${projectId}`, JSON.stringify(current));
    }
    return { ok: true };
  } catch (err) {
    return makeStorageError(err, 'Falha ao registrar final desbloqueado');
  }
}

// Unlocked CG Gallery
export function getUnlockedCGs(projectId: string): string[] {
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_UNLOCKED_CGS}${projectId}`);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export function recordUnlockedCG(projectId: string, sceneId: string): StorageOperationResult {
  try {
    const current = getUnlockedCGs(projectId);
    if (!current.includes(sceneId)) {
      current.push(sceneId);
      localStorage.setItem(`${STORAGE_KEY_UNLOCKED_CGS}${projectId}`, JSON.stringify(current));
    }
    return { ok: true };
  } catch (err) {
    return makeStorageError(err, 'Falha ao registrar CG desbloqueada');
  }
}

export function clearUnlockedGalleries(projectId: string): StorageOperationResult {
  try {
    localStorage.removeItem(`${STORAGE_KEY_UNLOCKED_ENDINGS}${projectId}`);
    localStorage.removeItem(`${STORAGE_KEY_UNLOCKED_CGS}${projectId}`);
    return { ok: true };
  } catch (err) {
    return makeStorageError(err, 'Falha ao limpar galerias do projeto');
  }
}
