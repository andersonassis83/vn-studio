/**
 * VN Studio - Headless Route Simulator UI Panel
 */

import React, { useMemo, useState } from 'react';
import { EditorLocateTarget, VNProject } from '../../types/vn';
import {
  RouteSimulationReport,
  simulateProjectRoutes,
} from '../../utils/routeSimulator';
import { triggerTextDownload, sanitizeProjectSlug } from '../../utils/gameExporter';
import { audioEngine } from '../../utils/audioEngine';
import {
  Play,
  Download,
  AlertTriangle,
  CheckCircle2,
  GitBranch,
  Lock,
  Repeat,
  Award,
  MapPin,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

interface RouteSimulatorPanelProps {
  project: VNProject;
  onLocateElement?: (target: EditorLocateTarget) => void;
}

export const RouteSimulatorPanel: React.FC<RouteSimulatorPanelProps> = ({
  project,
  onLocateElement,
}) => {
  const [maxStates, setMaxStates] = useState<number>(2500);
  const [maxDepth, setMaxDepth] = useState<number>(40);
  const [expandedEndingId, setExpandedEndingId] = useState<string | null>(null);
  const [runKey, setRunKey] = useState<number>(0);

  const report: RouteSimulationReport = useMemo(() => {
    void runKey;
    return simulateProjectRoutes(project, { maxStates, maxDepth });
  }, [project, maxStates, maxDepth, runKey]);

  const handleRunSimulation = () => {
    audioEngine.playSfx('choice');
    setRunKey((k) => k + 1);
  };

  const handleExportReport = () => {
    audioEngine.playSfx('chime');
    const slug = sanitizeProjectSlug(project.title);
    triggerTextDownload(
      JSON.stringify(report, null, 2),
      `${slug}_simulacao_rotas.json`
    );
  };

  return (
    <div className="space-y-6">
      {/* Controls Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-amber-400" />
            <span>Simulador Headless de Rotas e Progressão</span>
          </h3>
          <p className="text-xs text-slate-400 mt-1 max-w-2xl">
            Executa todas as bifurcações, uso/fusão opcionais de inventário, efeitos de variáveis, hotspots Point & Click e condições finais sem renderização audiovisual usando exatamente as regras do player.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs">
            <span className="text-slate-400">Estados máx:</span>
            <select
              value={maxStates}
              onChange={(e) => setMaxStates(Number(e.target.value))}
              className="bg-transparent text-amber-300 font-mono font-bold focus:outline-none"
            >
              <option value={500} className="bg-slate-950">500</option>
              <option value={1500} className="bg-slate-950">1500</option>
              <option value={2500} className="bg-slate-950">2500</option>
              <option value={5000} className="bg-slate-950">5000</option>
            </select>
          </div>

          <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs">
            <span className="text-slate-400">Profundidade:</span>
            <select
              value={maxDepth}
              onChange={(e) => setMaxDepth(Number(e.target.value))}
              className="bg-transparent text-sky-300 font-mono font-bold focus:outline-none"
            >
              <option value={20} className="bg-slate-950">20</option>
              <option value={40} className="bg-slate-950">40</option>
              <option value={80} className="bg-slate-950">80</option>
            </select>
          </div>

          <button
            onClick={handleRunSimulation}
            className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 shadow-md"
          >
            <Play className="w-3.5 h-3.5 fill-slate-950" />
            <span>Reexecutar</span>
          </button>

          <button
            onClick={handleExportReport}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs rounded-xl border border-slate-700 transition-colors flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar Relatório (.json)</span>
          </button>
        </div>
      </div>

      {/* Inconclusive Analysis Banner */}
      {report.inconclusive && (
        <div className="p-4 rounded-2xl bg-amber-950/40 border border-amber-500/40 text-amber-200 text-xs flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold text-amber-300">Análise Parcial / Inconclusiva</div>
            <p className="mt-0.5 text-amber-200/90">
              {report.inconclusiveReason} Aumente o orçamento de estados ou profundidade para continuar explorando caminhos profundos ou ciclos longos.
            </p>
          </div>
        </div>
      )}

      {/* Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
          <div className="text-xl font-bold font-mono text-white">{report.metrics.exploredStates}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Estados Explorados</div>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
          <div className="text-xl font-bold font-mono text-emerald-400">
            {report.metrics.reachableScenesCount}/{report.metrics.totalScenes}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Cenas Alcançáveis</div>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
          <div className="text-xl font-bold font-mono text-amber-400">
            {report.metrics.reachableEndingsCount}/{report.metrics.totalEndings}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Finais Alcançados</div>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
          <div className={`text-xl font-bold font-mono ${report.metrics.softLocksCount > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
            {report.metrics.softLocksCount}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Soft-Locks Reais</div>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
          <div className={`text-xl font-bold font-mono ${report.neverUnlockedTriggers.length > 0 ? 'text-orange-400' : 'text-emerald-400'}`}>
            {report.neverUnlockedTriggers.length}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Gatilhos Travados</div>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
          <div className="text-xl font-bold font-mono text-sky-400">{report.metrics.loopsObservedCount}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Loops Detectados</div>
        </div>
      </div>

      {/* Main Details Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Reachable Endings & Sample Traces */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
            <Award className="w-4 h-4 text-emerald-400" />
            <span>Finais Comprovadamente Alcançáveis ({report.reachableEndings.length})</span>
          </h4>
          {report.reachableEndings.length === 0 ? (
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs text-rose-300">
              Nenhum final alcançado na simulação atual.
            </div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {report.reachableEndings.map((end) => {
                const isExpanded = expandedEndingId === end.endingId;
                return (
                  <div
                    key={end.endingId}
                    className="rounded-xl bg-slate-950 border border-slate-800 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-bold text-white">{end.endingTitle}</span>
                        <span className="ml-2 text-[10px] font-mono text-emerald-400">
                          [{end.endingType}] · {end.sampleSteps.length} passos
                        </span>
                      </div>
                      <button
                        onClick={() =>
                          setExpandedEndingId(isExpanded ? null : end.endingId)
                        }
                        className="px-2 py-1 text-[11px] text-slate-300 hover:text-white bg-slate-900 rounded-lg border border-slate-800 flex items-center gap-1"
                      >
                        <span>{isExpanded ? 'Ocultar Rota' : 'Ver Rota'}</span>
                        {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                      </button>
                    </div>
                    {isExpanded && (
                      <div className="pt-2 border-t border-slate-800/80 space-y-1.5 text-[11px]">
                        {end.sampleSteps.map((step, sIdx) => (
                          <div key={sIdx} className="text-slate-300 flex items-center gap-2">
                            <span className="text-slate-500 font-mono w-5">{sIdx + 1}.</span>
                            <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 font-mono text-[9px] text-slate-400">
                              {step.actionType}
                            </span>
                            <span className="text-amber-300 font-medium">{step.actionLabel}</span>
                          </div>
                        ))}
                        <div className="pt-1 text-[10px] font-mono text-slate-400">
                          Vars finais: {JSON.stringify(end.finalVariables)}
                          {end.finalInventory.length > 0 && ` · Itens: ${end.finalInventory.join(', ')}`}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Blockers: Unreachable Endings, Soft Locks, Locked Triggers */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
            <Lock className="w-4 h-4 text-rose-400" />
            <span>Bloqueios, Condições Impossíveis e Inalcançáveis</span>
          </h4>

          {report.unreachableEndings.length === 0 &&
          report.unreachableScenes.length === 0 &&
          report.neverUnlockedTriggers.length === 0 &&
          report.softLocks.length === 0 ? (
            <div className="p-4 rounded-xl bg-emerald-950/30 border border-emerald-700/40 text-emerald-300 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Todas as cenas visitadas, gatilhos e finais passaram sem bloqueios!</span>
            </div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1 text-xs">
              {report.softLocks.map((sl, idx) => (
                <div
                  key={`sl_${idx}`}
                  className="p-3 rounded-xl bg-rose-950/30 border border-rose-700/40 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-rose-300">
                      Soft-Lock em "{sl.sceneTitle}"
                    </span>
                    {onLocateElement && (
                      <button
                        onClick={() => onLocateElement({ tab: 'SCRIPT', sceneId: sl.sceneId })}
                        className="px-2 py-0.5 text-[10px] font-semibold bg-slate-900 text-amber-300 border border-slate-700 rounded-lg hover:bg-slate-800 flex items-center gap-1"
                      >
                        <MapPin className="w-3 h-3" />
                        <span>Localizar</span>
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-rose-200/80">{sl.reason}</p>
                </div>
              ))}

              {report.neverUnlockedTriggers.map((tr, idx) => (
                <div
                  key={`tr_${idx}`}
                  className="p-3 rounded-xl bg-orange-950/30 border border-orange-700/40 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-orange-300">
                      Gatilho nunca desbloqueado ({tr.elementType}): "{tr.elementLabel}"
                    </span>
                    {onLocateElement && (
                      <button
                        onClick={() => onLocateElement({ tab: 'SCRIPT', sceneId: tr.sceneId })}
                        className="px-2 py-0.5 text-[10px] font-semibold bg-slate-900 text-amber-300 border border-slate-700 rounded-lg hover:bg-slate-800 flex items-center gap-1 shrink-0"
                      >
                        <MapPin className="w-3 h-3" />
                        <span>Localizar</span>
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-orange-200/80">
                    Cena "{tr.sceneTitle}" · Motivo: {tr.reason}
                  </p>
                </div>
              ))}

              {report.unreachableEndings.map((ue) => (
                <div
                  key={ue.endingId}
                  className="p-3 rounded-xl bg-amber-950/30 border border-amber-700/40 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-amber-300">
                      Final Inalcançável: "{ue.endingTitle}"
                    </span>
                    {onLocateElement && (
                      <button
                        onClick={() => onLocateElement({ tab: 'ENDINGS', endingId: ue.endingId })}
                        className="px-2 py-0.5 text-[10px] font-semibold bg-slate-900 text-amber-300 border border-slate-700 rounded-lg hover:bg-slate-800 flex items-center gap-1"
                      >
                        <MapPin className="w-3 h-3" />
                        <span>Localizar</span>
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-amber-200/80">{ue.reason}</p>
                </div>
              ))}

              {report.unreachableScenes.map((us) => (
                <div
                  key={us.id}
                  className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2"
                >
                  <span className="text-[11px] text-slate-300">
                    Cena não visitada na simulação: <strong>{us.title}</strong> ({us.id})
                  </span>
                  {onLocateElement && (
                    <button
                      onClick={() => onLocateElement({ tab: 'CANVAS', sceneId: us.id })}
                      className="px-2 py-0.5 text-[10px] font-semibold bg-slate-900 text-amber-300 border border-slate-700 rounded-lg hover:bg-slate-800 flex items-center gap-1 shrink-0"
                    >
                      <MapPin className="w-3 h-3" />
                      <span>Localizar</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Loops Observed */}
      {report.loopsObserved.length > 0 && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-2.5">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
            <Repeat className="w-4 h-4 text-sky-400" />
            <span>Ciclos / Retornos Observados nas Rotas ({report.loopsObserved.length})</span>
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
            {report.loopsObserved.map((lp, idx) => (
              <div
                key={idx}
                className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-[11px] text-slate-300 flex items-center justify-between gap-2"
              >
                <span>
                  <span className="font-mono text-sky-300">{lp.fromSceneId}</span> &rarr;{' '}
                  <span className="font-mono text-amber-300">{lp.toSceneId}</span> ({lp.via})
                </span>
                {onLocateElement && (
                  <button
                    onClick={() => onLocateElement({ tab: 'CANVAS', sceneId: lp.fromSceneId })}
                    className="text-[10px] text-amber-400 hover:underline shrink-0"
                  >
                    Ver nó
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
