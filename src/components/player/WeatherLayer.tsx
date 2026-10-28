/**
 * VN Studio - Weather & Alpha Channel Atmospheric Effects
 * 60 FPS HTML5 Canvas engine for Rain, Snow, Fog, Embers, and Vignette
 */

import React, { useEffect, useRef } from 'react';
import { VNWeatherEffect } from '../../types/vn';

interface WeatherLayerProps {
  effect?: VNWeatherEffect;
  className?: string;
}

export const WeatherLayer: React.FC<WeatherLayerProps> = ({ effect = 'none', className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (effect === 'none' || !effect) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let width = (canvas.width = canvas.parentElement?.clientWidth || window.innerWidth);
    let height = (canvas.height = canvas.parentElement?.clientHeight || window.innerHeight);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = canvas.parentElement?.clientWidth || window.innerWidth;
      height = canvas.height = canvas.parentElement?.clientHeight || window.innerHeight;
    };

    window.addEventListener('resize', handleResize);

    // Particle structures based on effect
    interface Particle {
      x: number;
      y: number;
      speedY: number;
      speedX: number;
      size: number;
      alpha: number;
      angle?: number;
      angleSpeed?: number;
    }

    const particles: Particle[] = [];
    const count =
      effect === 'rain'
        ? 140
        : effect === 'snow'
        ? 80
        : effect === 'fog'
        ? 18
        : effect === 'embers'
        ? 45
        : 0;

    for (let i = 0; i < count; i++) {
      if (effect === 'rain') {
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          speedY: 14 + Math.random() * 8,
          speedX: -1.5 - Math.random() * 1.5,
          size: 15 + Math.random() * 14,
          alpha: 0.25 + Math.random() * 0.45,
        });
      } else if (effect === 'snow') {
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          speedY: 1.2 + Math.random() * 2,
          speedX: (Math.random() - 0.5) * 1.2,
          size: 2 + Math.random() * 3.5,
          alpha: 0.3 + Math.random() * 0.6,
          angle: Math.random() * Math.PI * 2,
          angleSpeed: 0.02 + Math.random() * 0.03,
        });
      } else if (effect === 'fog') {
        particles.push({
          x: Math.random() * width,
          y: height * 0.3 + Math.random() * (height * 0.7),
          speedY: 0,
          speedX: 0.3 + Math.random() * 0.5,
          size: 180 + Math.random() * 220,
          alpha: 0.08 + Math.random() * 0.12,
        });
      } else if (effect === 'embers') {
        particles.push({
          x: Math.random() * width,
          y: height + Math.random() * 60,
          speedY: -1.2 - Math.random() * 2,
          speedX: (Math.random() - 0.5) * 1.5,
          size: 2 + Math.random() * 3,
          alpha: 0.4 + Math.random() * 0.5,
          angle: Math.random() * Math.PI * 2,
        });
      }
    }

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      if (effect === 'rain') {
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.65)';
        ctx.lineWidth = 1.2;
        ctx.lineCap = 'round';

        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + p.speedX * 2, p.y + p.size);
          ctx.stroke();

          p.y += p.speedY;
          p.x += p.speedX;

          if (p.y > height) {
            p.y = -p.size;
            p.x = Math.random() * width;
          }
          if (p.x < 0) p.x = width;
        }
      } else if (effect === 'snow') {
        ctx.fillStyle = '#ffffff';

        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          if (p.angle !== undefined && p.angleSpeed !== undefined) {
            p.angle += p.angleSpeed;
            p.x += Math.sin(p.angle) * 0.8;
          }

          p.y += p.speedY;
          if (p.y > height) {
            p.y = -10;
            p.x = Math.random() * width;
          }
          if (p.x > width) p.x = 0;
          if (p.x < 0) p.x = width;

          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 255, 255, ${p.alpha})`;
          ctx.fill();
        }
      } else if (effect === 'fog') {
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          p.x += p.speedX;
          if (p.x - p.size > width) {
            p.x = -p.size;
            p.y = height * 0.3 + Math.random() * (height * 0.7);
          }

          const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size);
          grad.addColorStop(0, `rgba(226, 232, 240, ${p.alpha})`);
          grad.addColorStop(0.6, `rgba(203, 213, 225, ${p.alpha * 0.5})`);
          grad.addColorStop(1, 'rgba(203, 213, 225, 0)');

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (effect === 'embers') {
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          p.y += p.speedY;
          p.x += p.speedX + Math.sin(p.y * 0.05) * 0.5;

          if (p.y < -20) {
            p.y = height + 10;
            p.x = Math.random() * width;
          }

          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(251, 146, 60, ${p.alpha})`;
          ctx.shadowBlur = 6;
          ctx.shadowColor = '#f97316';
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
    };
  }, [effect]);

  if (effect === 'none' || !effect) return null;

  return (
    <div className={`absolute inset-0 pointer-events-none overflow-hidden ${className}`}>
      {effect === 'vignette' ? (
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(0,0,0,0.85)_100%)] pointer-events-none" />
      ) : (
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />
      )}
    </div>
  );
};
