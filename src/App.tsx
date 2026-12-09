import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { invoke } from '@tauri-apps/api/tauri';
import { useAppStore } from './store/appStore';
import Toolbar from './components/Toolbar';
import CanvasArea from './components/CanvasArea';
import type { CanvasAreaHandle } from './components/CanvasArea';
import type { ProjectFile } from './model/documentModel';
import LayersPanel from './components/LayersPanel';
import PalettePanel from './components/PalettePanel';
import StatusBar from './components/StatusBar';

function App() {
  const canvasRef = useRef<CanvasAreaHandle>(null);
  const setTool = useAppStore((state) => state.setTool);
  const undo = useAppStore((state) => state.undo);
  const redo = useAppStore((state) => state.redo);
  const currentImageSrc = useAppStore((state) => state.currentImageSrc);
  const setImage = useAppStore((state) => state.setImage);
  const setTabletStatus = useAppStore((state) => state.setTabletStatus);

  useEffect(() => {
    if (!currentImageSrc || useAppStore.getState().currentImage) return;
    const image = new Image();
    image.onload = () => setImage(image);
    image.src = currentImageSrc;
  }, [currentImageSrc, setImage]);

  useEffect(() => {
    invoke<{ native_bridge: boolean }>('get_tablet_capabilities')
      .then((capabilities) => setTabletStatus(capabilities.native_bridge ? 'native' : 'pointer-events'))
      .catch(() => setTabletStatus('pointer-events'));
  }, [setTabletStatus]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if typing in an input field
      if ((e.target as HTMLElement).tagName === 'INPUT' || 
          (e.target as HTMLElement).tagName === 'TEXTAREA') {
        return;
      }

      switch (e.key.toLowerCase()) {
        case 'z':
          if (e.ctrlKey && e.shiftKey) {
            redo();
            e.preventDefault();
          } else if (e.ctrlKey) {
            undo();
            e.preventDefault();
          }
          break;
        case 'v':
          setTool('select');
          e.preventDefault();
          break;
        case 'h':
          setTool('pan');
          e.preventDefault();
          break;
        case 'i':
          setTool('picker');
          e.preventDefault();
          break;
        case 'g':
          setTool('fill');
          e.preventDefault();
          break;
        case 'b':
          setTool('brush');
          e.preventDefault();
          break;
        case 'e':
          setTool('eraser');
          e.preventDefault();
          break;
        case '+':
        case '=':
          if (e.ctrlKey) {
            useAppStore.setState((state) => ({ 
              zoom: Math.min(state.zoom + 0.2, 5) 
            }));
            e.preventDefault();
          }
          break;
        case '-':
          if (e.ctrlKey) {
            useAppStore.setState((state) => ({ 
              zoom: Math.max(state.zoom - 0.2, 0.2) 
            }));
            e.preventDefault();
          }
          break;
        case '0':
          if (e.ctrlKey) {
            useAppStore.setState({ zoom: 1, panX: 0, panY: 0 });
            e.preventDefault();
          }
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [redo, setTool, undo]);

  const handleImageImport = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.src = e.target?.result as string;
      img.onload = () => setImage(img);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden">
      {/* Menu Bar */}
      <MenuBar canvasRef={canvasRef} />

      {/* Main Layout */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Toolbar */}
        <Toolbar />

        {/* Canvas Area (center) */}
        <CanvasArea ref={canvasRef} onImageImport={handleImageImport} />

        {/* Right Panels */}
        <div className="w-64 bg-studio-panel border-l border-studio-border flex flex-col">
          <LayersPanel />
          <PalettePanel />
        </div>
      </div>

      {/* Status Bar */}
      <StatusBar />
    </div>
  );
}

// Menu bar component
function MenuBar({ canvasRef }: { canvasRef: RefObject<CanvasAreaHandle> }) {
  const clearImage = useAppStore((state) => state.clearImage);
  const setImage = useAppStore((state) => state.setImage);

  return (
    <div className="h-10 bg-studio-bg border-b border-studio-border flex items-center px-2">
      {/* File menu */}
      <div className="flex gap-4 text-sm">
        <select
          onChange={(e) => {
            if (e.target.value === 'new') {
              clearImage();
            } else if (e.target.value === 'open') {
              const input = document.createElement('input');
              input.type = 'file';
              input.accept = 'image/*';
              input.onchange = (ev) => {
                const file = (ev.target as HTMLInputElement).files?.[0];
                if (file) {
                  const reader = new FileReader();
                  reader.onload = (evt) => {
                    const img = new Image();
                    img.src = evt.target?.result as string;
                    img.onload = () => setImage(img);
                  };
                  reader.readAsDataURL(file);
                } else if (e.target.value === 'save') {
                  canvasRef.current?.saveProject().catch((error: unknown) => {
                    window.alert(error instanceof Error ? error.message : 'Project save failed.');
                  });
                } else if (e.target.value === 'load') {
                  const input = document.createElement('input');
                  input.type = 'file';
                  input.accept = '.json,application/json';
                  input.onchange = async () => {
                    const file = input.files?.[0];
                    if (!file) return;
                    try {
                      const project = JSON.parse(await file.text()) as ProjectFile;
                      await canvasRef.current?.loadProject(project);
                    } catch (error) {
                      window.alert(error instanceof Error ? error.message : 'Project load failed.');
                    }
                  };
                  input.click();
                } else if (e.target.value === 'export-png') {
                  canvasRef.current?.exportImage('png');
                } else if (e.target.value === 'export-jpeg') {
                  canvasRef.current?.exportImage('jpeg');
                }
              };
              input.click();
            }
            e.target.value = '';
          }}
          className="px-2 py-1 hover:bg-studio-panel rounded transition-colors cursor-pointer bg-transparent text-gray-300"
        >
          <option value="">File</option>
          <option value="new">New Project</option>
          <option value="open">Open Image...</option>
          <option value="save">Save Project</option>
          <option value="load">Load Project</option>
          <option value="export-png">Export PNG</option>
          <option value="export-jpeg">Export JPEG</option>
        </select>

        <div className="px-2 py-1 hover:bg-studio-panel rounded transition-colors text-gray-400 cursor-not-allowed">
          Edit
        </div>

        <div className="px-2 py-1 hover:bg-studio-panel rounded transition-colors text-gray-400 cursor-not-allowed">
          View
        </div>

        <button className="px-2 py-1 hover:bg-studio-panel rounded transition-colors text-studio-accent cursor-not-allowed">
          AI
        </button>
      </div>
    </div>
  );
}

export default App;