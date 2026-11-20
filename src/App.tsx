/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { VNProject, VNPlaytestStartTarget } from './types/vn';
import { ProjectList } from './components/dashboard/ProjectList';
import { ProjectEditor } from './components/editor/ProjectEditor';
import { VNPlayer } from './components/player/VNPlayer';
import { SAMPLE_PROJECT_VESPER } from './data/sampleProjects';
import { getStoredProjects } from './utils/storage';

export default function App() {
  const [currentView, setCurrentView] = useState<'DASHBOARD' | 'EDITOR' | 'PLAYER'>('DASHBOARD');
  const [playtestTarget, setPlaytestTarget] = useState<VNPlaytestStartTarget | undefined>(undefined);
  const [activeProject, setActiveProject] = useState<VNProject>(() => {
    const list = getStoredProjects();
    return list[0] || SAMPLE_PROJECT_VESPER;
  });

  const handleOpenEditor = (project: VNProject) => {
    setPlaytestTarget(undefined);
    setActiveProject(project);
    setCurrentView('EDITOR');
  };

  const handlePlayGame = (project: VNProject, startTarget?: VNPlaytestStartTarget) => {
    setActiveProject(project);
    setPlaytestTarget(startTarget);
    setCurrentView('PLAYER');
  };

  const handleReturnToDashboard = () => {
    setPlaytestTarget(undefined);
    setCurrentView('DASHBOARD');
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 selection:bg-amber-500 selection:text-black">
      {currentView === 'DASHBOARD' && (
        <ProjectList
          onOpenProject={handleOpenEditor}
          onPlayProject={(p) => handlePlayGame(p)}
        />
      )}

      {currentView === 'EDITOR' && (
        <ProjectEditor
          initialProject={activeProject}
          onExit={handleReturnToDashboard}
          onPlay={(p, target) => handlePlayGame(p, target)}
        />
      )}

      {currentView === 'PLAYER' && (
        <VNPlayer
          project={activeProject}
          initialTestTarget={playtestTarget}
          isEditorPlaytest={Boolean(playtestTarget)}
          onExit={handleReturnToDashboard}
          onOpenEditor={() => {
            setPlaytestTarget(undefined);
            setCurrentView('EDITOR');
          }}
        />
      )}
    </div>
  );
}
