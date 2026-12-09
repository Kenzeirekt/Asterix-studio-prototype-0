import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { useAppStore } from '../store/appStore';
import type { PointerSample } from '../types';
import { DocumentModel, type ProjectFile } from '../model/documentModel';

interface CanvasAreaProps {
  onImageImport: (file: File) => void;
}

export interface CanvasAreaHandle {
  exportImage: (format: 'png' | 'jpeg') => void;
  saveProject: () => Promise<void>;
  loadProject: (project: ProjectFile) => Promise<void>;
}

interface Point {
  x: number;
  y: number;
}

const CanvasArea = forwardRef<CanvasAreaHandle, CanvasAreaProps>(function CanvasArea({ onImageImport }, ref) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const documentModel = useRef(new DocumentModel());
  const pendingProject = useRef<ProjectFile | null>(null);
  const history = useRef<ReturnType<DocumentModel['snapshot']>[]>([]);
  const redoHistory = useRef<ReturnType<DocumentModel['snapshot']>[]>([]);
  const activeStroke = useRef(false);
  const lastPoint = useRef<Point | null>(null);
  const lastSample = useRef<PointerSample | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });
  const [selectionDrag, setSelectionDrag] = useState<{ start: Point; current: Point } | null>(null);

  const currentImage = useAppStore((state) => state.currentImage);
  const currentImageSrc = useAppStore((state) => state.currentImageSrc);
  const zoom = useAppStore((state) => state.zoom);
  const panX = useAppStore((state) => state.panX);
  const panY = useAppStore((state) => state.panY);
  const tool = useAppStore((state) => state.tool);
  const layers = useAppStore((state) => state.layers);
  const activeLayerId = useAppStore((state) => state.activeLayerId);
  const palette = useAppStore((state) => state.palette);
  const brush = useAppStore((state) => state.brush);
  const brushPresets = useAppStore((state) => state.brushPresets);
  const applyBrushPreset = useAppStore((state) => state.applyBrushPreset);
  const selectRegion = useAppStore((state) => state.selectRegion);
  const clearSelection = useAppStore((state) => state.clearSelection);
  const setImage = useAppStore((state) => state.setImage);
  const setLayers = useAppStore((state) => state.setLayers);
  const addToHistory = useAppStore((state) => state.addToHistory);
  const registerHistoryHandlers = useAppStore((state) => state.registerHistoryHandlers);

  const selectedColor = brush.color || palette[0]?.hex || '#ff6b35';

  const ensureLayerCanvases = useCallback(() => {
    if (!currentImage) return;
    documentModel.current.initialize(currentImage.width, currentImage.height);
    documentModel.current.ensureLayers(layers);
  }, [currentImage, layers]);

  const commitHistory = useCallback(() => {
    history.current.push(documentModel.current.snapshot());
    redoHistory.current = [];
    addToHistory('canvas edit');
  }, [addToHistory]);

  useEffect(() => {
    registerHistoryHandlers(() => {
      const previous = history.current.pop();
      if (!previous) return;
      redoHistory.current.push(documentModel.current.snapshot());
      documentModel.current.restore(previous);
    }, () => {
      const next = redoHistory.current.pop();
      if (!next) return;
      history.current.push(documentModel.current.snapshot());
      documentModel.current.restore(next);
    });
  }, [registerHistoryHandlers]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const resize = () => setCanvasSize({ width: viewport.clientWidth, height: viewport.clientHeight });
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    history.current = [];
    redoHistory.current = [];
    ensureLayerCanvases();
    const project = pendingProject.current;
    if (project && currentImage && project.image === currentImage.src) {
      pendingProject.current = null;
      documentModel.current.restoreRasterData(project).catch((error: unknown) => {
        window.alert(error instanceof Error ? error.message : 'Project raster data could not be restored.');
      });
    }
  }, [currentImageSrc, ensureLayerCanvases]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !currentImage || canvasSize.width === 0 || canvasSize.height === 0) return;
    canvas.width = canvasSize.width;
    canvas.height = canvasSize.height;
    const context = canvas.getContext('2d')!;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#181818';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.save();
    context.translate(panX, panY);
    context.scale(zoom, zoom);
    context.globalAlpha = 1;
    context.drawImage(currentImage, 0, 0);
    layers.forEach((layer) => {
      if (!layer.visible) return;
      const layerCanvas = documentModel.current.getLayerCanvas(layer.id);
      if (!layerCanvas) return;
      context.globalAlpha = layer.opacity;
      context.globalCompositeOperation = layer.blendMode === 'erase'
        ? 'destination-out'
        : layer.blendMode === 'normal' ? 'source-over' : layer.blendMode;
      context.drawImage(layerCanvas, 0, 0);
    });
    context.restore();
    context.globalAlpha = 1;
    context.globalCompositeOperation = 'source-over';
    if (selectionDrag) {
      const x = Math.min(selectionDrag.start.x, selectionDrag.current.x);
      const y = Math.min(selectionDrag.start.y, selectionDrag.current.y);
      const width = Math.abs(selectionDrag.current.x - selectionDrag.start.x);
      const height = Math.abs(selectionDrag.current.y - selectionDrag.start.y);
      context.strokeStyle = '#38bdf8';
      context.lineWidth = 2;
      context.setLineDash([8, 5]);
      context.strokeRect(x, y, width, height);
      context.setLineDash([]);
    }
  }, [canvasSize, currentImage, layers, panX, panY, selectionDrag, zoom]);

  useEffect(() => {
    draw();
  }, [draw]);

  useImperativeHandle(ref, () => ({
    exportImage: (format) => {
      if (!currentImage) {
        window.alert('Import an image before exporting.');
        return;
      }
      const output = documentModel.current.composite(currentImage, layers);
      const link = document.createElement('a');
      link.download = `comiccolor-export.${format}`;
      link.href = output.toDataURL(format === 'jpeg' ? 'image/jpeg' : 'image/png', format === 'jpeg' ? 0.92 : undefined);
      link.click();
    },
    saveProject: async () => {
      if (!currentImage) {
        window.alert('Import an image before saving a project.');
        return;
      }
      const project = await documentModel.current.serialize(currentImage, layers);
      const link = document.createElement('a');
      link.download = 'comiccolor-project.json';
      link.href = URL.createObjectURL(new Blob([JSON.stringify(project)], { type: 'application/json' }));
      link.click();
      URL.revokeObjectURL(link.href);
    },
    loadProject: async (project) => {
      if (project.format !== 'comiccolor-project' || project.version !== 1 || !project.image) {
        throw new Error('Unsupported or invalid ComicColor project file.');
      }
      const image = new Image();
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error('The project image could not be loaded.'));
        image.src = project.image;
      });
      setImage(image);
      setLayers(project.layers.map(({ raster: _raster, maskRaster: _maskRaster, ...layer }) => layer));
      pendingProject.current = project;
    },
  }), [currentImage, draw, layers, setImage, setLayers]);

  const screenToImage = (point: Point): Point => ({
    x: Math.floor((point.x - panX) / zoom),
    y: Math.floor((point.y - panY) / zoom),
  });

  const getPointer = (event: React.PointerEvent<HTMLCanvasElement>): Point => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  };

  const drawBrush = (from: PointerSample, to: PointerSample) => {
    const layer = layers.find((item) => item.id === activeLayerId);
    const target = documentModel.current.getLayerCanvas(activeLayerId);
    if (!target || !layer || layer.locked) return;
    const context = target.getContext('2d')!;
    const pressure = Math.max(from.pressure, to.pressure);
    context.strokeStyle = tool === 'eraser' ? '#000000' : selectedColor;
    context.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over';
    context.globalAlpha = brush.pressureOpacity ? brush.opacity * pressure : brush.opacity;
    context.lineWidth = Math.max(1, brush.size * (brush.pressureSize ? 0.25 + pressure * 0.75 : 1));
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
    context.stroke();
    context.globalAlpha = 1;
    context.globalCompositeOperation = 'source-over';
  };

  const floodFill = (point: Point) => {
    const layer = layers.find((item) => item.id === activeLayerId);
    const target = documentModel.current.getLayerCanvas(activeLayerId);
    if (!target || !layer || layer.locked) return;
    const context = target.getContext('2d')!;
    const image = context.getImageData(0, 0, target.width, target.height);
    if (point.x < 0 || point.y < 0 || point.x >= target.width || point.y >= target.height) return;
    const start = (point.y * target.width + point.x) * 4;
    const fill = selectedColor.match(/[0-9a-f]{2}/gi)?.map((value) => parseInt(value, 16)) ?? [255, 107, 53];
    const targetColor = image.data.slice(start, start + 4);
    const matches = (index: number) => targetColor.every((value, offset) => image.data[index + offset] === value);
    const queue: Point[] = [point];
    const visited = new Uint8Array(target.width * target.height);
    while (queue.length) {
      const current = queue.pop()!;
      if (current.x < 0 || current.y < 0 || current.x >= target.width || current.y >= target.height) continue;
      const pixel = current.y * target.width + current.x;
      const index = pixel * 4;
      if (visited[pixel] || !matches(index)) continue;
      visited[pixel] = 1;
      image.data[index] = fill[0];
      image.data[index + 1] = fill[1];
      image.data[index + 2] = fill[2];
      image.data[index + 3] = 255;
      queue.push({ x: current.x + 1, y: current.y });
      queue.push({ x: current.x - 1, y: current.y });
      queue.push({ x: current.x, y: current.y + 1 });
      queue.push({ x: current.x, y: current.y - 1 });
    }
    context.putImageData(image, 0, 0);
  };

  const pickColor = (point: Point) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const pixel = canvas.getContext('2d')!.getImageData(point.x, point.y, 1, 1).data;
    const hex = `#${[pixel[0], pixel[1], pixel[2]].map((value) => value.toString(16).padStart(2, '0')).join('')}`;
    navigator.clipboard?.writeText(hex).catch(() => undefined);
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const screenPoint = getPointer(event);
    if (tool === 'pan') {
      event.currentTarget.setPointerCapture(event.pointerId);
      lastPoint.current = screenPoint;
      return;
    }
    const imagePoint = screenToImage(screenPoint);
    if (tool === 'select') {
      setSelectionDrag({ start: screenPoint, current: screenPoint });
      return;
    }
    if (tool === 'picker') {
      pickColor(screenPoint);
      return;
    }
    commitHistory();
    if (tool === 'fill') floodFill(imagePoint);
    if (tool === 'brush' || tool === 'eraser') {
      activeStroke.current = true;
      const sample = getSample(event, imagePoint);
      lastSample.current = sample;
      drawBrush(sample, sample);
    }
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const screenPoint = getPointer(event);
    if (tool === 'pan' && lastPoint.current) {
      const delta = { x: screenPoint.x - lastPoint.current.x, y: screenPoint.y - lastPoint.current.y };
      useAppStore.setState((state) => ({ panX: state.panX + delta.x, panY: state.panY + delta.y }));
      lastPoint.current = screenPoint;
      return;
    }
    if (tool === 'select' && selectionDrag) {
      setSelectionDrag({ ...selectionDrag, current: screenPoint });
      return;
    }
    if ((tool === 'brush' || tool === 'eraser') && activeStroke.current && lastSample.current) {
      const imagePoint = screenToImage(screenPoint);
      const sample = getSample(event, imagePoint);
      drawBrush(lastSample.current, sample);
      lastSample.current = sample;
      draw();
    }
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (tool === 'pan') {
      lastPoint.current = null;
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (tool === 'brush' || tool === 'eraser') {
      activeStroke.current = false;
      lastSample.current = null;
      draw();
    }
    if (tool === 'select' && selectionDrag) {
      const start = screenToImage(selectionDrag.start);
      const current = screenToImage(selectionDrag.current);
      selectRegion({
        x: Math.min(start.x, current.x),
        y: Math.min(start.y, current.y),
        width: Math.abs(current.x - start.x),
        height: Math.abs(current.y - start.y),
      });
      setSelectionDrag(null);
    }
  };

  const handleWheel = (event: React.WheelEvent<HTMLCanvasElement>) => {
    event.preventDefault();
    const pointer = getPointer(event as unknown as React.PointerEvent<HTMLCanvasElement>);
    const oldZoom = zoom;
    const nextZoom = Math.min(Math.max(oldZoom * (event.deltaY < 0 ? 1.1 : 0.9), 0.2), 5);
    const imagePoint = { x: (pointer.x - panX) / oldZoom, y: (pointer.y - panY) / oldZoom };
    useAppStore.setState({
      zoom: nextZoom,
      panX: pointer.x - imagePoint.x * nextZoom,
      panY: pointer.y - imagePoint.y * nextZoom,
    });
  };

  return (
    <div ref={viewportRef} className="flex-1 bg-studio-canvas overflow-hidden relative">
      {!currentImage && (
        <button onClick={handleImageUpload} className="absolute inset-0 m-auto h-32 text-gray-400 hover:text-white">
          <span className="block text-lg">Import a comic page to start</span>
          <span className="block text-xs mt-2">PNG, JPEG, or WEBP</span>
        </button>
      )}
      <canvas
        ref={canvasRef}
        className={`absolute inset-0 ${currentImage ? 'block' : 'hidden'} ${tool === 'pan' ? 'cursor-grab' : 'cursor-crosshair'}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
      />
      {currentImage && (
        <div className="absolute bottom-4 left-4 flex items-center gap-2 bg-studio-panel px-3 py-1.5 rounded border border-studio-border text-xs text-gray-300">
          <span>{Math.round(zoom * 100)}%</span>
          {(tool === 'brush' || tool === 'eraser') && (
            <>
              <select
                aria-label="Brush preset"
                value=""
                onChange={(event) => {
                  if (event.target.value) applyBrushPreset(event.target.value);
                }}
                className="bg-studio-bg border border-studio-border rounded px-1"
              >
                <option value="">Preset</option>
                {brushPresets.map((preset) => <option key={preset.id} value={preset.id}>{preset.name}</option>)}
              </select>
              <label className="flex items-center gap-1">
                Size
                <input aria-label="Brush size" type="range" min="1" max="200" value={brush.size} onChange={(event) => useAppStore.getState().setBrush({ size: Number(event.target.value) })} />
              </label>
              <label className="flex items-center gap-1">
                Opacity
                <input aria-label="Brush opacity" type="range" min="0.05" max="1" step="0.05" value={brush.opacity} onChange={(event) => useAppStore.getState().setBrush({ opacity: Number(event.target.value) })} />
              </label>
              <label title="Pressure controls size">
                <input type="checkbox" checked={brush.pressureSize} onChange={(event) => useAppStore.getState().setBrush({ pressureSize: event.target.checked })} /> S
              </label>
              <label title="Pressure controls opacity">
                <input type="checkbox" checked={brush.pressureOpacity} onChange={(event) => useAppStore.getState().setBrush({ pressureOpacity: event.target.checked })} /> O
              </label>
            </>
          )}
          {tool === 'select' && (
            <button onClick={clearSelection} className="text-gray-400 hover:text-white">Clear selection</button>
          )}
        </div>
      )}
      <div className="absolute top-4 left-4 bg-studio-panel px-3 py-1.5 rounded text-sm text-gray-300 border border-studio-border">
        {tool.charAt(0).toUpperCase() + tool.slice(1)} · {layers.find((layer) => layer.id === activeLayerId)?.name ?? 'Layer'}
      </div>
    </div>
  );

  function handleImageUpload() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = () => {
      const file = input.files?.[0];
      if (file) onImageImport(file);
    };
    input.click();
  }

  function getSample(event: React.PointerEvent<HTMLCanvasElement>, point: Point): PointerSample {
    return {
      ...point,
      pressure: event.pointerType === 'pen' ? event.pressure || 0.5 : 1,
      tiltX: event.tiltX,
      tiltY: event.tiltY,
      pointerType: event.pointerType,
    };
  }
});

export default CanvasArea;
