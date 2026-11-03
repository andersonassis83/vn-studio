/**
 * VN Studio - Studio Presentation (Splash Intro Screen)
 * Plays the official "a-brain GAMES" studio intro video.
 * If any genuine failure occurs (corrupted file, network error, decoder failure),
 * gracefully falls back to the styled default presentation.
 */

import React, { useState, useEffect, useRef } from 'react';
import { VNStudioIntroConfig } from '../../types/vn';
import { audioEngine } from '../../utils/audioEngine';
import { SkipForward, Volume2, VolumeX, AlertCircle, Play } from 'lucide-react';

interface StudioIntroScreenProps {
  studioIntro?: VNStudioIntroConfig;
  onComplete: () => void;
  forceFallbackPreview?: boolean;
}

export const StudioIntroScreen: React.FC<StudioIntroScreenProps> = ({
  studioIntro,
  onComplete,
  forceFallbackPreview = false,
}) => {
  const primaryVideoUrl = studioIntro?.videoUrl || '/assets/aistudio/abrain-presentation_a83c4ce6.mp4';
  const allowSkip = studioIntro?.allowSkip !== false;
  const fallbackDuration = studioIntro?.fallbackDuration || 3800;

  const [useFallback, setUseFallback] = useState<boolean>(forceFallbackPreview);
  const [fallbackReason, setFallbackReason] = useState<string | null>(
    forceFallbackPreview ? 'Pré-visualização da apresentação padrão' : null
  );
  const [isFadingOut, setIsFadingOut] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(true); // Start muted to ensure 100% autoplay compliance
  const [showUnmuteHint, setShowUnmuteHint] = useState<boolean>(true);
  const [needsUserClickToPlay, setNeedsUserClickToPlay] = useState<boolean>(false);
  const [fallbackProgress, setFallbackProgress] = useState<number>(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoStartedRef = useRef<boolean>(false);
  const fallbackTimerRef = useRef<number | null>(null);
  const progressTimerRef = useRef<number | null>(null);
  const safetyTimeoutRef = useRef<number | null>(null);

  // Smooth finish transition
  const handleFinish = () => {
    if (isFadingOut) return;
    setIsFadingOut(true);
    setTimeout(() => {
      onComplete();
    }, 600); // 600ms fade to black
  };

  const clearSafetyTimer = () => {
    if (safetyTimeoutRef.current) {
      clearTimeout(safetyTimeoutRef.current);
      safetyTimeoutRef.current = null;
    }
  };

  // Keyboard skip listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (allowSkip && (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape')) {
        e.preventDefault();
        handleFinish();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [allowSkip, isFadingOut]);

  // Video Autoplay Initialization
  useEffect(() => {
    if (forceFallbackPreview) {
      setUseFallback(true);
      return;
    }

    const video = videoRef.current;
    if (!video) return;

    // Safety timeout: only if video completely fails to play after 6000ms
    safetyTimeoutRef.current = window.setTimeout(() => {
      if (!videoStartedRef.current) {
        console.warn('Vídeo não iniciou após tempo limite de segurança. Ativando fallback padrão.');
        setFallbackReason('Tempo limite de reprodução excedido');
        setUseFallback(true);
      }
    }, 6500);

    // Initial attempt: play muted first (guaranteed browser support)
    const startPlayback = async () => {
      try {
        video.muted = true;
        setIsMuted(true);
        await video.play();
        videoStartedRef.current = true;
        setIsPlaying(true);
        clearSafetyTimer();

        // After muted playback has successfully started, try unmuting if permitted
        setTimeout(async () => {
          try {
            video.muted = false;
            setIsMuted(false);
            setShowUnmuteHint(false);
          } catch {
            // Unmuting requires explicit user interaction, keep muted and show hint
            video.muted = true;
            setIsMuted(true);
            setShowUnmuteHint(true);
          }
        }, 150);
      } catch (err) {
        console.warn('Autoplay bloqueado pelo navegador. Exibindo botão para iniciar.', err);
        setNeedsUserClickToPlay(true);
      }
    };

    startPlayback();

    return () => {
      clearSafetyTimer();
    };
  }, [forceFallbackPreview]);

  // Handle explicit user interaction to play or unmute
  const handleUserInteract = async () => {
    const video = videoRef.current;
    if (!video) return;

    try {
      video.muted = false;
      setIsMuted(false);
      setShowUnmuteHint(false);
      setNeedsUserClickToPlay(false);
      await video.play();
      videoStartedRef.current = true;
      setIsPlaying(true);
      clearSafetyTimer();
    } catch {
      // If unmuting still fails, play muted
      video.muted = true;
      setIsMuted(true);
      await video.play().catch(() => {});
      videoStartedRef.current = true;
      setIsPlaying(true);
      clearSafetyTimer();
    }
  };

  const handleVideoPlaying = () => {
    videoStartedRef.current = true;
    setIsPlaying(true);
    clearSafetyTimer();
  };

  const handleVideoTimeUpdate = () => {
    const video = videoRef.current;
    if (video && video.currentTime > 0.1) {
      videoStartedRef.current = true;
      setIsPlaying(true);
      clearSafetyTimer();
    }
  };

  const handleVideoError = (e: React.SyntheticEvent<HTMLVideoElement, Event>) => {
    const target = e.currentTarget;
    const mediaError = target.error;
    console.warn('Erro detectado no elemento de vídeo:', mediaError);
    // Only fallback if error is real and persistent
    setFallbackReason(
      mediaError?.code === 4
        ? 'Formato de vídeo não suportado ou arquivo não encontrado'
        : 'Falha na decodificação ou reprodução de vídeo'
    );
    setUseFallback(true);
  };

  // Fallback animation timer and sound effect
  useEffect(() => {
    if (!useFallback) return;

    // Trigger procedural studio chime / sound
    try {
      audioEngine.playSfx('dramatic');
    } catch {
      // Audio engine optional
    }

    const startTime = Date.now();
    progressTimerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(100, (elapsed / fallbackDuration) * 100);
      setFallbackProgress(progress);
      if (progress >= 100) {
        if (progressTimerRef.current) clearInterval(progressTimerRef.current);
      }
    }, 40);

    fallbackTimerRef.current = window.setTimeout(() => {
      handleFinish();
    }, fallbackDuration);

    return () => {
      if (fallbackTimerRef.current) clearTimeout(fallbackTimerRef.current);
      if (progressTimerRef.current) clearInterval(progressTimerRef.current);
    };
  }, [useFallback, fallbackDuration]);

  return (
    <div
      onClick={handleUserInteract}
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black overflow-hidden select-none transition-opacity duration-700 cursor-pointer ${
        isFadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* 1. Real Video Presentation Layer */}
      {!useFallback && (
        <div className="relative w-full h-full flex items-center justify-center bg-black">
          <video
            ref={videoRef}
            playsInline
            autoPlay
            muted={isMuted}
            preload="auto"
            onPlaying={handleVideoPlaying}
            onTimeUpdate={handleVideoTimeUpdate}
            onEnded={handleFinish}
            onError={handleVideoError}
            className="w-full h-full object-contain max-h-screen"
          >
            <source src={primaryVideoUrl} type="video/mp4" />
            <source src="/assets/aistudio/abrain-presentation_a83c4ce6.mp4" type="video/mp4" />
            <source src="/video/abrain-presentation.mp4" type="video/mp4" />
          </video>

          {/* Prominent Click-to-Play if Browser Blocked Initial Autoplay */}
          {needsUserClickToPlay && (
            <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-black/85 backdrop-blur-sm animate-fade-in p-6 text-center">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleUserInteract();
                }}
                className="group relative flex items-center gap-3 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-cyan-600 to-amber-500 hover:from-cyan-500 hover:to-amber-400 text-white font-bold text-sm sm:text-base shadow-[0_0_40px_rgba(6,182,212,0.5)] transition-all hover:scale-105"
              >
                <Play className="w-5 h-5 fill-white" />
                <span>Iniciar Apresentação (a-brain GAMES)</span>
              </button>
              <p className="mt-3 text-xs text-slate-400">
                Clique para iniciar o vídeo com som original
              </p>
            </div>
          )}

          {/* Unmute / Sound Hint if playing muted */}
          {showUnmuteHint && isPlaying && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleUserInteract();
              }}
              className="absolute top-6 left-6 z-20 flex items-center gap-2 px-3.5 py-2 rounded-full bg-slate-900/90 hover:bg-slate-800 text-cyan-300 hover:text-cyan-200 text-xs font-semibold border border-cyan-500/50 shadow-2xl backdrop-blur transition-all animate-pulse"
              title="Clique para ativar som da vinheta"
            >
              <VolumeX className="w-4 h-4 text-rose-400" />
              <span>Clique para Ativar Áudio 🔊</span>
            </button>
          )}

          {/* Sound status when unmuted */}
          {!isMuted && isPlaying && (
            <div className="absolute top-6 left-6 z-20 flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-900/70 text-emerald-400 text-[11px] border border-emerald-500/30 backdrop-blur">
              <Volume2 className="w-3.5 h-3.5" />
              <span>Áudio Ativado</span>
            </div>
          )}
        </div>
      )}

      {/* 2. Default Presentation Fallback (Apresentação Default: "a-brain GAMES") */}
      {useFallback && (
        <div className="relative w-full h-full flex flex-col items-center justify-center bg-slate-950 overflow-hidden">
          {/* Cybernetic Radial Grid & Glows */}
          <div className="absolute inset-0 z-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-cyan-950/40 via-slate-950 to-black" />
          <div className="absolute inset-0 z-0 bg-[linear-gradient(to_right,#08334415_1px,transparent_1px),linear-gradient(to_bottom,#08334415_1px,transparent_1px)] bg-[size:3rem_3rem]" />

          {/* Pulsing Central Energy Rings */}
          <div className="absolute w-96 h-96 rounded-full border border-cyan-500/20 animate-ping opacity-25 pointer-events-none" />
          <div className="absolute w-[30rem] h-[30rem] rounded-full border border-amber-500/15 animate-pulse pointer-events-none" />

          {/* Main Logo & Emblem Presentation */}
          <div className="relative z-10 flex flex-col items-center text-center px-4 max-w-xl animate-fade-in">
            {/* Animated Brain Synapse SVG Emblem */}
            <div className="relative mb-6">
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-gradient-to-br from-cyan-500/20 via-slate-900 to-amber-500/20 border border-cyan-400/40 p-3 shadow-[0_0_50px_rgba(6,182,212,0.35)] flex items-center justify-center relative overflow-hidden group">
                <div className="absolute inset-0 opacity-30 bg-[radial-gradient(#38bdf8_1px,transparent_1px)] [background-size:8px_8px]" />

                {/* Stylized Brain Hemisphere SVG */}
                <svg
                  viewBox="0 0 100 100"
                  className="w-16 h-16 sm:w-20 sm:h-20 text-cyan-400 filter drop-shadow-[0_0_12px_rgba(56,189,248,0.8)] animate-pulse"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path
                    d="M 50 20 C 35 20, 22 30, 22 45 C 22 55, 27 63, 33 68 C 30 73, 32 82, 40 82 C 45 82, 48 78, 50 75"
                    className="stroke-cyan-400"
                  />
                  <path
                    d="M 32 36 C 40 38, 42 48, 38 54 C 36 57, 44 64, 46 60"
                    strokeWidth="2.5"
                    className="stroke-cyan-300"
                  />
                  <path
                    d="M 50 20 C 65 20, 78 30, 78 45 C 78 55, 73 63, 67 68 C 70 73, 68 82, 60 82 C 55 82, 52 78, 50 75"
                    className="stroke-amber-400"
                  />
                  <path
                    d="M 68 36 C 60 38, 58 48, 62 54 C 64 57, 56 64, 54 60"
                    strokeWidth="2.5"
                    className="stroke-amber-300"
                  />
                  <circle cx="50" cy="20" r="3" fill="#38bdf8" className="animate-ping" />
                  <circle cx="50" cy="75" r="3" fill="#f59e0b" />
                  <line x1="50" y1="20" x2="50" y2="75" stroke="#38bdf8" strokeWidth="2" strokeDasharray="3 3" />
                </svg>

                <div className="absolute inset-0 bg-gradient-to-b from-transparent via-cyan-400/10 to-transparent animate-shimmer" />
              </div>

              <div className="absolute -inset-2 bg-gradient-to-r from-cyan-500/20 to-amber-500/20 rounded-2xl blur-xl -z-10" />
            </div>

            {/* Studio Name: a-brain GAMES */}
            <div className="flex items-baseline justify-center gap-1.5 flex-wrap">
              <span className="text-4xl sm:text-5xl md:text-6xl font-black lowercase tracking-tighter text-cyan-400 drop-shadow-[0_0_25px_rgba(34,211,238,0.7)]">
                a-brain
              </span>
              <span className="text-3xl sm:text-4xl md:text-5xl font-black uppercase tracking-[0.25em] text-amber-400 ml-2 drop-shadow-[0_0_25px_rgba(251,191,36,0.7)]">
                GAMES
              </span>
            </div>

            <div className="mt-3 flex items-center justify-center gap-2">
              <div className="h-px w-8 bg-gradient-to-r from-transparent to-cyan-500/50" />
              <span className="text-xs sm:text-sm font-mono uppercase tracking-[0.4em] text-slate-400 font-semibold">
                Studio Presentation
              </span>
              <div className="h-px w-8 bg-gradient-to-l from-transparent to-cyan-500/50" />
            </div>

            {fallbackReason && (
              <div className="mt-4 flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-900/80 border border-slate-800 text-[10px] text-slate-400">
                <AlertCircle className="w-3 h-3 text-cyan-400 shrink-0" />
                <span>{fallbackReason} (Apresentação Padrão Ativada)</span>
              </div>
            )}
          </div>

          {/* Progress Bar at Bottom */}
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-slate-900">
            <div
              className="h-full bg-gradient-to-r from-cyan-500 via-amber-400 to-cyan-400 transition-all duration-75"
              style={{ width: `${fallbackProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* Skip Button */}
      {allowSkip && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            handleFinish();
          }}
          className="absolute bottom-8 right-8 z-40 flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900/85 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-700/60 shadow-2xl backdrop-blur transition-all duration-200 group"
          title="Pular apresentação (Espaço / Enter / Esc)"
        >
          <span className="text-xs font-medium tracking-wide">Pular Apresentação</span>
          <SkipForward className="w-4 h-4 text-amber-400 group-hover:translate-x-0.5 transition-transform" />
          <span className="hidden sm:inline-block text-[10px] font-mono text-slate-500 border border-slate-700/80 rounded px-1.5 py-0.5">
            ESC
          </span>
        </button>
      )}
    </div>
  );
};
