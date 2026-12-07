/**
 * VN Studio - Schema Versioning & Deterministic Migrations
 * Migrates legacy/unversioned project JSONs to CURRENT_SCHEMA_VERSION
 * without altering narrative logic (broken links or invalid conditions remain intact
 * so the strict ProjectValidator can diagnose them).
 */

import { CURRENT_SCHEMA_VERSION, VNProject } from '../types/vn';
import { DEFAULT_STUDIO_INTRO_VIDEO, normalizeAssetPath } from './fallbackRegistry';

export interface SchemaMigrationResult {
  project: Record<string, unknown>;
  fromVersion: number;
  toVersion: number;
  migrationsApplied: string[];
}

/**
 * Normalizes structural schema upgrades from v0/v1 -> v2 deterministically.
 * Does NOT repair broken scene links or narrative errors.
 */
export function migrateVNProject(rawInput: unknown): SchemaMigrationResult {
  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    return {
      project: {},
      fromVersion: 0,
      toVersion: CURRENT_SCHEMA_VERSION,
      migrationsApplied: [],
    };
  }

  const clone = JSON.parse(JSON.stringify(rawInput)) as Record<string, unknown>;
  const detectedVersion =
    typeof clone.schemaVersion === 'number' && Number.isFinite(clone.schemaVersion)
      ? clone.schemaVersion
      : 1;

  const migrationsApplied: string[] = [];

  // Migration 1 -> 2:
  // - Ensure schemaVersion = 2
  // - Ensure titleScreen.studioIntro defaults exist if omitted on legacy projects
  // - Normalize legacy single `condition` on choices cleanly while keeping compatibility
  // - Normalize legacy asset paths from src/images/* -> src/images/{characters,environments}/*
  if (detectedVersion < 2) {
    clone.schemaVersion = 2;
    migrationsApplied.push('v1->v2: Definido schemaVersion = 2');

    if (typeof clone.thumbnail === 'string') {
      const normalizedThumb = normalizeAssetPath(clone.thumbnail);
      if (normalizedThumb !== clone.thumbnail) {
        clone.thumbnail = normalizedThumb;
        migrationsApplied.push('v1->v2: Normalizado caminho de thumbnail para diretórios categorizados');
      }
    }

    if (clone.titleScreen && typeof clone.titleScreen === 'object') {
      const ts = clone.titleScreen as Record<string, unknown>;
      if (typeof ts.background === 'string') {
        ts.background = normalizeAssetPath(ts.background);
      }
      if (!ts.studioIntro) {
        ts.studioIntro = {
          enabled: true,
          videoUrl: DEFAULT_STUDIO_INTRO_VIDEO,
          fallbackDuration: 3800,
          allowSkip: true,
        };
        migrationsApplied.push('v1->v2: Adicionada configuração padrão de studioIntro');
      }
    }

    if (Array.isArray(clone.scenes)) {
      clone.scenes.forEach((sc: unknown) => {
        if (!sc || typeof sc !== 'object') return;
        const scene = sc as Record<string, unknown>;
        if (typeof scene.background === 'string') {
          scene.background = normalizeAssetPath(scene.background);
        }
        if (Array.isArray(scene.charactersOnStage)) {
          scene.charactersOnStage.forEach((ch: unknown) => {
            if (ch && typeof ch === 'object') {
              const charObj = ch as Record<string, unknown>;
              if (typeof charObj.characterImage === 'string') {
                charObj.characterImage = normalizeAssetPath(charObj.characterImage);
              }
            }
          });
        }
        if (Array.isArray(scene.dialogues)) {
          scene.dialogues.forEach((dl: unknown) => {
            if (dl && typeof dl === 'object') {
              const dialObj = dl as Record<string, unknown>;
              if (typeof dialObj.characterImage === 'string') {
                dialObj.characterImage = normalizeAssetPath(dialObj.characterImage);
              }
              if (typeof dialObj.backgroundOverride === 'string') {
                dialObj.backgroundOverride = normalizeAssetPath(dialObj.backgroundOverride);
              }
            }
          });
        }
      });
    }

    if (!Array.isArray(clone.items)) {
      clone.items = [];
      migrationsApplied.push('v1->v2: Inicializado array opcional items');
    }
    if (!Array.isArray(clone.itemRecipes)) {
      clone.itemRecipes = [];
      migrationsApplied.push('v1->v2: Inicializado array opcional itemRecipes');
    }
  }

  return {
    project: clone,
    fromVersion: detectedVersion,
    toVersion: CURRENT_SCHEMA_VERSION,
    migrationsApplied,
  };
}

/**
 * Ensures an existing VNProject object carries the current schemaVersion.
 */
export function stampCurrentSchemaVersion(project: VNProject): VNProject {
  if (project.schemaVersion === CURRENT_SCHEMA_VERSION) return project;
  return {
    ...project,
    schemaVersion: CURRENT_SCHEMA_VERSION,
  };
}
