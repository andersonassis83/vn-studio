/**
 * VN Studio - Stage Layer Renderer with Alpha Channel
 * Supports Transparent PNG, Animated GIF, and HTML5 Loopable Video (WebM/MP4)
 */

import React, { useState } from 'react';
import { VNStageLayer } from '../../types/vn';

interface StageLayerRendererProps {
  layers?: VNStageLayer[];
}

export const StageLayerRenderer: React.FC<StageLayerRendererProps> = ({ layers = [] }) => {
  const [failedLayerIds, setFailedLayerIds] = useState<Set<string>>(new Set());

  if (!layers || layers.length === 0) return null;

  const handleMediaError = (layerId: string) => {
    setFailedLayerIds((prev) => new Set(prev).add(layerId));
  };

  return (
    <>
      {layers
        .filter((l) => l.enabled && !failedLayerIds.has(l.id))
        .map((layer) => {
          const style: React.CSSProperties = {
            opacity: layer.opacity ?? 1,
            mixBlendMode: layer.blendMode || 'normal',
            zIndex: layer.zIndex ?? 15,
          };

          if (layer.type === 'video') {
            return (
              <div
                key={layer.id}
                className="absolute inset-0 pointer-events-none overflow-hidden"
                style={style}
              >
                <video
                  src={layer.url}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                  onError={() => handleMediaError(layer.id)}
                />
              </div>
            );
          }

          // Image or GIF layer with alpha channel
          return (
            <div
              key={layer.id}
              className="absolute inset-0 pointer-events-none overflow-hidden flex items-center justify-center"
              style={style}
            >
              <img
                src={layer.url}
                alt={layer.name || 'Camada de Palco'}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
                onError={() => handleMediaError(layer.id)}
              />
            </div>
          );
        })}
    </>
  );
};
