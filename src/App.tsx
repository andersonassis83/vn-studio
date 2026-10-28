/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { VNProject } from './types/vn';
import { ProjectList } from './components/dashboard/ProjectList';
import { ProjectEditor } from './components/editor/ProjectEditor';
import { VNPlayer } from './components/player/VNPlayer';
import { SAMPLE_PROJECT_VESPER } from './data/sampleProjects';
import { getStoredProjects } from './utils/storage';

export default function App() {
  const [currentView, setCurrentView] = useState<'DASHBOARD' | 'EDITOR' | 'PLAYER'>('DASHBOARD');
  const [activeProject, setActiveProject] = useState<VNProject>(() => {
    const list = getStoredProjects();
    return list[0] || SAMPLE_PROJECT_VESPER;
  });

  const handleOpenEditor = (project: VNProject) => {
    setActiveProject(project);
    setCurrentView('EDITOR');
  };

  const handlePlayGame = (project: VNProject) => {
    setActiveProject(project);
    setCurrentView('PLAYER');
  };

  const handleReturnToDashboard = () => {
    setCurrentView('DASHBOARD');
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 selection:bg-amber-500 selection:text-black">
      {currentView === 'DASHBOARD' && (
        <ProjectList
          onOpenProject={handleOpenEditor}
          onPlayProject={handlePlayGame}
        />
      )}

      {currentView === 'EDITOR' && (
        <ProjectEditor
          initialProject={activeProject}
          onExit={handleReturnToDashboard}
          onPlay={(p) => {
            setActiveProject(p);
            setCurrentView('PLAYER');
          }}
        />
      )}

      {currentView === 'PLAYER' && (
        <VNPlayer
          project={activeProject}
          onExit={handleReturnToDashboard}
          onOpenEditor={() => setCurrentView('EDITOR')}
        />
      )}
    </div>
  );
}
