/**
 * Offline Persistence and JSON Import/Export for VN Studio
 */

import { VNProject, VNSaveState } from '../types/vn';
import { INITIAL_SAMPLE_PROJECTS } from '../data/sampleProjects';
import { validateAndRepairVNProject } from './fallbackRegistry';
import { migrateVNProject } from './schemaMigration';

const STORAGE_KEY_PROJECTS = 'vn_studio_projects_v2';
const STORAGE_KEY_UNLOCKED_ENDINGS = 'vn_studio_unlocked_endings_';
const STORAGE_KEY_SAVE_SLOTS = 'vn_studio_saves_';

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
    if (!Array.isArray(parsed) || parsed.length === 0) {
      saveStoredProjects(INITIAL_SAMPLE_PROJECTS);
      return INITIAL_SAMPLE_PROJECTS;
    }
    const repaired = parsed.map(
      (p) => validateAndRepairVNProject(migrateVNProject(p).project).fixedProject
    );
    return repaired;
  } catch {
    return INITIAL_SAMPLE_PROJECTS;
  }
}

export function saveStoredProjects(projects: VNProject[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_PROJECTS, JSON.stringify(projects));
  } catch (err) {
    console.error('Falha ao salvar projetos no localStorage:', err);
  }
}

export function getProjectById(id: string): VNProject | null {
  const projects = getStoredProjects();
  return projects.find((p) => p.id === id) || null;
}

export function saveOrUpdateProject(project: VNProject): void {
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
  saveStoredProjects(projects);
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

  saveOrUpdateProject(clone);
  return clone;
}

export function deleteProject(projectId: string): boolean {
  const projects = getStoredProjects();
  const filtered = projects.filter((p) => p.id !== projectId);
  saveStoredProjects(filtered);
  // Clear saves and unlocked endings
  try {
    localStorage.removeItem(`${STORAGE_KEY_SAVE_SLOTS}${projectId}`);
    localStorage.removeItem(`${STORAGE_KEY_UNLOCKED_ENDINGS}${projectId}`);
  } catch {
    // ignore
  }
  return true;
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

// Import JSON text or file
export function importProjectFromJson(jsonString: string) {
  try {
    const raw = JSON.parse(jsonString);
    const report = validateAndRepairVNProject(raw);
    if (report.valid || report.fixedProject) {
      saveOrUpdateProject(report.fixedProject);
    }
    return report;
  } catch (err) {
    return {
      valid: false,
      errors: [`Erro de sintaxe JSON: ${(err as Error).message}`],
      warnings: [],
      fallbacksApplied: [],
      fixedProject: null as unknown as VNProject,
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

export function saveGameSlot(saveState: VNSaveState): void {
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
  } catch (err) {
    console.error('Erro ao salvar slot do jogo:', err);
  }
}

export function deleteSaveSlot(projectId: string, slotNumber: number): void {
  try {
    const slots = getSaveSlots(projectId).filter((s) => s.slotNumber !== slotNumber);
    localStorage.setItem(`${STORAGE_KEY_SAVE_SLOTS}${projectId}`, JSON.stringify(slots));
  } catch {
    // ignore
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

export function recordUnlockedEnding(projectId: string, endingId: string): void {
  try {
    const current = getUnlockedEndings(projectId);
    if (!current.includes(endingId)) {
      current.push(endingId);
      localStorage.setItem(`${STORAGE_KEY_UNLOCKED_ENDINGS}${projectId}`, JSON.stringify(current));
    }
  } catch {
    // ignore
  }
}

const STORAGE_KEY_UNLOCKED_CGS = 'vn_studio_unlocked_cgs_';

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

export function recordUnlockedCG(projectId: string, sceneId: string): void {
  try {
    const current = getUnlockedCGs(projectId);
    if (!current.includes(sceneId)) {
      current.push(sceneId);
      localStorage.setItem(`${STORAGE_KEY_UNLOCKED_CGS}${projectId}`, JSON.stringify(current));
    }
  } catch {
    // ignore
  }
}
