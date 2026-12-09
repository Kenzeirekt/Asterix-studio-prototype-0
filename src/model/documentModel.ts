import type { BlendMode, Layer } from '../types';

export interface RasterSnapshot {
  layers: Record<string, ImageData>;
}

export interface ProjectFile {
  format: 'comiccolor-project';
  version: 1;
  image: string;
  layers: Array<Layer & { raster: string; maskRaster?: string }>;
}

function toCompositeOperation(mode: BlendMode): GlobalCompositeOperation {
  switch (mode) {
    case 'multiply':
      return 'multiply';
    case 'screen':
      return 'screen';
    case 'overlay':
      return 'overlay';
    case 'erase':
      return 'destination-out';
    default:
      return 'source-over';
  }
}

export class DocumentModel {
  private readonly layerCanvases = new Map<string, HTMLCanvasElement>();
  private readonly maskCanvases = new Map<string, HTMLCanvasElement>();
  private width = 0;
  private height = 0;

  initialize(width: number, height: number): void {
    if (this.width === width && this.height === height) return;
    this.width = width;
    this.height = height;
    this.layerCanvases.clear();
    this.maskCanvases.clear();
  }

  ensureLayers(layers: Layer[]): void {
    layers.forEach((layer) => {
      if (!this.layerCanvases.has(layer.id)) {
        this.layerCanvases.set(layer.id, this.createCanvas());
      }
      if (layer.type === 'mask' && !this.maskCanvases.has(layer.id)) {
        this.maskCanvases.set(layer.id, this.createCanvas());
      }
    });
    const ids = new Set(layers.map((layer) => layer.id));
    [...this.layerCanvases.keys()].forEach((id) => {
      if (!ids.has(id)) this.layerCanvases.delete(id);
    });
    [...this.maskCanvases.keys()].forEach((id) => {
      if (!ids.has(id)) this.maskCanvases.delete(id);
    });
  }

  getLayerCanvas(id: string): HTMLCanvasElement | undefined {
    return this.layerCanvases.get(id);
  }

  getMaskCanvas(id: string): HTMLCanvasElement | undefined {
    return this.maskCanvases.get(id);
  }

  duplicateLayer(sourceId: string, targetId: string): void {
    const source = this.layerCanvases.get(sourceId);
    const target = this.layerCanvases.get(targetId);
    if (!source || !target) return;
    target.getContext('2d')!.drawImage(source, 0, 0);
    const sourceMask = this.maskCanvases.get(sourceId);
    const targetMask = this.maskCanvases.get(targetId);
    if (sourceMask && targetMask) targetMask.getContext('2d')!.drawImage(sourceMask, 0, 0);
  }

  snapshot(): RasterSnapshot {
    const layers: Record<string, ImageData> = {};
    this.layerCanvases.forEach((canvas, id) => {
      layers[id] = canvas.getContext('2d')!.getImageData(0, 0, this.width, this.height);
    });
    return { layers };
  }

  restore(snapshot: RasterSnapshot): void {
    this.layerCanvases.forEach((canvas, id) => {
      const context = canvas.getContext('2d')!;
      context.clearRect(0, 0, this.width, this.height);
      if (snapshot.layers[id]) context.putImageData(snapshot.layers[id], 0, 0);
    });
  }

  composite(image: HTMLImageElement, layers: Layer[]): HTMLCanvasElement {
    const output = this.createCanvas();
    const context = output.getContext('2d')!;
    context.drawImage(image, 0, 0);
    layers.forEach((layer) => {
      if (!layer.visible) return;
      const raster = this.layerCanvases.get(layer.id);
      if (!raster) return;
      context.save();
      context.globalAlpha = layer.opacity;
      context.globalCompositeOperation = toCompositeOperation(layer.blendMode);
      context.drawImage(raster, 0, 0);
      const mask = layer.maskLayerId
        ? this.layerCanvases.get(layer.maskLayerId)
        : this.maskCanvases.get(layer.id);
      if (mask) {
        context.globalCompositeOperation = 'destination-in';
        context.globalAlpha = 1;
        context.drawImage(mask, 0, 0);
      }
      context.restore();
    });
    return output;
  }

  async serialize(image: HTMLImageElement, layers: Layer[]): Promise<ProjectFile> {
    return {
      format: 'comiccolor-project',
      version: 1,
      image: image.src,
      layers: layers.map((layer) => ({
        ...layer,
        raster: this.layerCanvases.get(layer.id)?.toDataURL('image/png') ?? '',
        maskRaster: this.maskCanvases.get(layer.id)?.toDataURL('image/png'),
      })),
    };
  }

  async restoreRasterData(project: ProjectFile): Promise<void> {
    for (const layer of project.layers) {
      const canvas = this.layerCanvases.get(layer.id);
      if (canvas && layer.raster) await this.loadIntoCanvas(layer.raster, canvas);
      const mask = this.maskCanvases.get(layer.id);
      if (mask && layer.maskRaster) await this.loadIntoCanvas(layer.maskRaster, mask);
    }
  }

  private createCanvas(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = this.width;
    canvas.height = this.height;
    return canvas;
  }

  private loadIntoCanvas(source: string, target: HTMLCanvasElement): Promise<void> {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        target.getContext('2d')!.drawImage(image, 0, 0);
        resolve();
      };
      image.onerror = () => reject(new Error('The project contains invalid raster data.'));
      image.src = source;
    });
  }
}
