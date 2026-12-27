import React, { useState, useRef, useEffect } from 'react';
import { CustomTrack, TrackObstacle, DEFAULT_TRACKS } from '../game/racingLogic';
import { Play, Save, Upload, Download, Trash2, Plus, ArrowLeft, ShieldAlert, Zap, CircleDot, Flag } from 'lucide-react';

interface TrackEditorProps {
  onBack: () => void;
  onTestDrive: (track: CustomTrack) => void;
  onSaveTrack?: (track: CustomTrack) => void;
}

const LOCAL_STORAGE_KEY = 'apex_custom_tracks';

export const TrackEditor: React.FC<TrackEditorProps> = ({ onBack, onTestDrive }) => {
  const [trackName, setTrackName] = useState('My Custom Circuit');
  const [theme, setTheme] = useState<CustomTrack['theme']>('cyber_neon');
  const [lengthMeters, setLengthMeters] = useState(1400);
  const [laps, setLaps] = useState(2);
  const [curvePoints, setCurvePoints] = useState<number[]>([0, 0.3, 0.6, 0.1, -0.4, -0.7, -0.2, 0.3, 0]);
  const [obstacles, setObstacles] = useState<TrackObstacle[]>([
    { id: 'obs-1', type: 'boost_pad', progress: 0.25, lane: 0 },
    { id: 'obs-2', type: 'oil_slick', progress: 0.50, lane: -1 },
    { id: 'obs-3', type: 'neon_gate', progress: 0.75, lane: 0 },
  ]);

  const [selectedTool, setSelectedTool] = useState<'curve' | 'boost_pad' | 'oil_slick' | 'chicane' | 'neon_gate'>('curve');
  const [selectedLane, setSelectedLane] = useState<number>(0);
  const [savedTracks, setSavedTracks] = useState<CustomTrack[]>([]);
  const [activeTab, setActiveTab] = useState<'design' | 'library'>('design');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingPointIdx = useRef<number | null>(null);

  // Load saved tracks on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (raw) {
        setSavedTracks(JSON.parse(raw));
      }
    } catch {
      // ignore
    }
  }, []);

  const getFullTrack = (): CustomTrack => ({
    id: `custom-${Date.now()}`,
    name: trackName.trim() || 'Custom Circuit',
    theme,
    lengthMeters,
    roadCurvePoints: curvePoints,
    obstacles,
    laps,
    description: `Custom ${theme.replace('_', ' ')} track (${lengthMeters}m, ${laps} ${laps === 1 ? 'sprint' : 'laps'})`,
  });

  const handleSaveToLibrary = () => {
    const newTrack = getFullTrack();
    const updated = [newTrack, ...savedTracks.filter((t) => t.name !== newTrack.name)];
    setSavedTracks(updated);
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }
    alert(`Track "${newTrack.name}" saved successfully!`);
  };

  const handleLoadTrack = (t: CustomTrack) => {
    setTrackName(t.name);
    setTheme(t.theme);
    setLengthMeters(t.lengthMeters);
    setLaps(t.laps);
    setCurvePoints(t.roadCurvePoints);
    setObstacles(t.obstacles || []);
    setActiveTab('design');
  };

  const handleDeleteSavedTrack = (id: string) => {
    const updated = savedTracks.filter((t) => t.id !== id);
    setSavedTracks(updated);
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }
  };

  const handleExportJson = () => {
    const track = getFullTrack();
    const blob = new Blob([JSON.stringify(track, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${track.name.toLowerCase().replace(/\s+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (parsed && parsed.name && Array.isArray(parsed.roadCurvePoints)) {
          handleLoadTrack(parsed);
        } else {
          alert('Invalid track file format');
        }
      } catch {
        alert('Could not parse JSON file');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Canvas visual editor rendering
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * 2;
    canvas.height = rect.height * 2;
    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);

    // Background grid
    ctx.fillStyle = '#0b0c16';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#181a2e';
    ctx.lineWidth = 1;
    const gridSize = 40;
    for (let x = 0; x < w; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Centerline / Track Ribbon
    const startY = h * 0.88;
    const endY = h * 0.12;
    const totalPoints = curvePoints.length;

    // Draw road surface polygon
    const leftPoints: { x: number; y: number }[] = [];
    const rightPoints: { x: number; y: number }[] = [];
    const centerPoints: { x: number; y: number }[] = [];

    const roadWidth = 90;

    for (let i = 0; i < totalPoints; i++) {
      const p = i / (totalPoints - 1);
      const y = startY - p * (startY - endY);
      const curve = curvePoints[i];
      const centerX = w * 0.5 + curve * (w * 0.35);

      centerPoints.push({ x: centerX, y });
      leftPoints.push({ x: centerX - roadWidth * 0.5, y });
      rightPoints.push({ x: centerX + roadWidth * 0.5, y });
    }

    // Asphalt path
    ctx.beginPath();
    ctx.moveTo(leftPoints[0].x, leftPoints[0].y);
    for (let i = 1; i < leftPoints.length; i++) {
      ctx.lineTo(leftPoints[i].x, leftPoints[i].y);
    }
    for (let i = rightPoints.length - 1; i >= 0; i--) {
      ctx.lineTo(rightPoints[i].x, rightPoints[i].y);
    }
    ctx.closePath();
    ctx.fillStyle = '#1c1e30';
    ctx.fill();

    // Road glowing borders
    ctx.strokeStyle = theme === 'cyber_neon' ? '#00f3ff' : theme === 'sunset_strip' ? '#ff007f' : '#38bdf8';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Dashed center line
    ctx.setLineDash([12, 10]);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(centerPoints[0].x, centerPoints[0].y);
    for (let i = 1; i < centerPoints.length; i++) {
      ctx.lineTo(centerPoints[i].x, centerPoints[i].y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Start Line
    const s1 = leftPoints[0];
    const s2 = rightPoints[0];
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(s1.x, s1.y);
    ctx.lineTo(s2.x, s2.y);
    ctx.stroke();

    ctx.fillStyle = '#22c55e';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('START', s2.x + 15, s2.y + 6);

    // Finish Line
    const f1 = leftPoints[leftPoints.length - 1];
    const f2 = rightPoints[rightPoints.length - 1];
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(f1.x, f1.y);
    ctx.lineTo(f2.x, f2.y);
    ctx.stroke();

    ctx.fillStyle = '#ef4444';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('FINISH', f2.x + 15, f2.y + 6);

    // Draw Obstacles on map
    obstacles.forEach((obs) => {
      const idx = Math.min(totalPoints - 1, Math.floor(obs.progress * (totalPoints - 1)));
      const nextIdx = Math.min(totalPoints - 1, idx + 1);
      const lerp = (obs.progress * (totalPoints - 1)) % 1;

      const pt1 = centerPoints[idx];
      const pt2 = centerPoints[nextIdx];
      const cx = pt1.x + (pt2.x - pt1.x) * lerp;
      const cy = pt1.y + (pt2.y - pt1.y) * lerp;

      const obsX = cx + obs.lane * (roadWidth * 0.32);

      ctx.save();
      ctx.translate(obsX, cy);

      if (obs.type === 'boost_pad') {
        ctx.fillStyle = '#00f3ff';
        ctx.shadowColor = '#00f3ff';
        ctx.shadowBlur = 10;
        ctx.fillRect(-10, -10, 20, 20);
      } else if (obs.type === 'oil_slick') {
        ctx.fillStyle = '#9333ea';
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.fill();
      } else if (obs.type === 'chicane') {
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-12, -8, 24, 16);
      } else if (obs.type === 'neon_gate') {
        ctx.fillStyle = '#ff007f';
        ctx.fillRect(-roadWidth * 0.45, -4, roadWidth * 0.9, 8);
      }
      ctx.restore();
    });

    // Draw interactive curve control points
    centerPoints.forEach((pt, index) => {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 9, 0, Math.PI * 2);
      ctx.fillStyle = index === draggingPointIdx.current ? '#ff007f' : '#00f3ff';
      ctx.shadowColor = '#00f3ff';
      ctx.shadowBlur = 8;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    });
  }, [curvePoints, obstacles, theme]);

  // Handle canvas mouse dragging for curve points
  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mouseX = (e.clientX - rect.left) * 2;
    const mouseY = (e.clientY - rect.top) * 2;

    const startY = canvas.height * 0.88;
    const endY = canvas.height * 0.12;
    const totalPoints = curvePoints.length;

    // Check if clicked near a curve point
    for (let i = 0; i < totalPoints; i++) {
      const p = i / (totalPoints - 1);
      const y = startY - p * (startY - endY);
      const curve = curvePoints[i];
      const centerX = canvas.width * 0.5 + curve * (canvas.width * 0.35);

      const dist = Math.hypot(mouseX - centerX, mouseY - y);
      if (dist < 25) {
        draggingPointIdx.current = i;
        return;
      }
    }

    // If obstacle tool is selected, place obstacle at this vertical track progress
    if (selectedTool !== 'curve') {
      const clampedY = Math.max(endY, Math.min(startY, mouseY));
      const progress = 1 - (clampedY - endY) / (startY - endY);
      const newObs: TrackObstacle = {
        id: `obs-${Date.now()}`,
        type: selectedTool,
        progress: Number(progress.toFixed(2)),
        lane: selectedLane,
      };
      setObstacles((prev) => [...prev, newObs]);
    }
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (draggingPointIdx.current === null) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mouseX = (e.clientX - rect.left) * 2;

    // Calculate new curve value (-1.0 to 1.0)
    const normalized = (mouseX - canvas.width * 0.5) / (canvas.width * 0.35);
    const clamped = Math.max(-1.0, Math.min(1.0, Number(normalized.toFixed(2))));

    setCurvePoints((prev) => {
      const copy = [...prev];
      if (draggingPointIdx.current !== null) {
        copy[draggingPointIdx.current] = clamped;
      }
      return copy;
    });
  };

  const handleCanvasMouseUp = () => {
    draggingPointIdx.current = null;
  };

  const addCurveWaypoint = () => {
    setCurvePoints((prev) => {
      const last = prev[prev.length - 1] || 0;
      return [...prev, Number((last + (Math.random() - 0.5) * 0.4).toFixed(2))];
    });
  };

  const removeCurveWaypoint = () => {
    if (curvePoints.length > 4) {
      setCurvePoints((prev) => prev.slice(0, -1));
    }
  };

  return (
    <div className="flex h-screen w-screen flex-col bg-[#0b0c16] text-white">
      {/* Top Header Bar */}
      <div className="flex flex-wrap items-center justify-between border-b border-gray-800 bg-[#121422] px-4 py-3">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="flex items-center gap-1.5 rounded-lg border border-gray-700 bg-gray-800 px-3 py-1.5 text-xs font-medium hover:bg-gray-700 transition"
          >
            <ArrowLeft className="h-4 w-4" />
            Exit Editor
          </button>
          <h1 className="text-lg font-black tracking-wider text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-pink-500">
            APEX TRACK ARCHITECT
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-lg bg-gray-800 p-0.5">
            <button
              onClick={() => setActiveTab('design')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                activeTab === 'design' ? 'bg-cyan-500 text-black font-bold' : 'text-gray-300'
              }`}
            >
              Design Canvas
            </button>
            <button
              onClick={() => setActiveTab('library')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                activeTab === 'library' ? 'bg-cyan-500 text-black font-bold' : 'text-gray-300'
              }`}
            >
              Saved Tracks ({savedTracks.length})
            </button>
          </div>

          <button
            onClick={handleSaveToLibrary}
            className="flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold hover:bg-blue-500 transition"
          >
            <Save className="h-3.5 w-3.5" />
            Save Track
          </button>

          <button
            onClick={() => onTestDrive(getFullTrack())}
            data-testid="test-drive-btn"
            className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-green-500 to-emerald-600 px-4 py-1.5 text-xs font-bold text-black shadow-lg shadow-green-500/20 hover:scale-105 transition"
          >
            <Play className="h-3.5 w-3.5 fill-black" />
            Race This Track
          </button>
        </div>
      </div>

      {activeTab === 'design' ? (
        <div className="flex flex-1 flex-col md:flex-row overflow-hidden">
          {/* Left Canvas Preview Area */}
          <div className="relative flex-1 bg-[#07080f] flex flex-col items-center justify-center p-4">
            <div className="relative h-full w-full max-w-2xl overflow-hidden rounded-xl border border-gray-800 shadow-2xl">
              <canvas
                ref={canvasRef}
                onMouseDown={handleCanvasMouseDown}
                onMouseMove={handleCanvasMouseMove}
                onMouseUp={handleCanvasMouseUp}
                className="h-full w-full cursor-crosshair select-none"
              />
              <div className="pointer-events-none absolute bottom-3 left-3 rounded-md bg-black/70 px-2.5 py-1 text-[11px] text-gray-400">
                Drag blue nodes to shape road curvature · Click with tool to place obstacles
              </div>
            </div>
          </div>

          {/* Right Inspector & Tools Sidebar */}
          <div className="w-full md:w-80 border-l border-gray-800 bg-[#0f111e] p-4 flex flex-col gap-4 overflow-y-auto">
            {/* Track Info */}
            <div className="flex flex-col gap-3 rounded-xl border border-gray-800 bg-[#161828] p-3.5">
              <span className="text-xs font-bold uppercase tracking-wider text-cyan-400">Track Properties</span>
              <div>
                <label className="text-[11px] font-medium text-gray-400">Track Name</label>
                <input
                  type="text"
                  value={trackName}
                  onChange={(e) => setTrackName(e.target.value)}
                  className="mt-1 w-full rounded-md border border-gray-700 bg-gray-900 px-2.5 py-1.5 text-xs font-semibold text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="text-[11px] font-medium text-gray-400">Environment Theme</label>
                <select
                  value={theme}
                  onChange={(e) => setTheme(e.target.value as CustomTrack['theme'])}
                  className="mt-1 w-full rounded-md border border-gray-700 bg-gray-900 px-2.5 py-1.5 text-xs text-white focus:border-cyan-400 focus:outline-none"
                >
                  <option value="cyber_neon">Cyber Neon Night</option>
                  <option value="sunset_strip">Sunset Boulevard Synth</option>
                  <option value="tokyo_midnight">Tokyo Midnight Highway</option>
                  <option value="desert_run">Desert Mirage Canyon</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-medium text-gray-400">Length ({lengthMeters}m)</label>
                  <input
                    type="range"
                    min="800"
                    max="3000"
                    step="100"
                    value={lengthMeters}
                    onChange={(e) => setLengthMeters(Number(e.target.value))}
                    className="mt-1 w-full accent-cyan-400"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-gray-400">Laps ({laps})</label>
                  <input
                    type="range"
                    min="1"
                    max="5"
                    value={laps}
                    onChange={(e) => setLaps(Number(e.target.value))}
                    className="mt-1 w-full accent-cyan-400"
                  />
                </div>
              </div>
            </div>

            {/* Path Waypoints Control */}
            <div className="flex flex-col gap-2 rounded-xl border border-gray-800 bg-[#161828] p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-pink-400">Curve Nodes</span>
                <span className="text-[11px] text-gray-400">{curvePoints.length} Waypoints</span>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={addCurveWaypoint}
                  className="flex flex-1 items-center justify-center gap-1 rounded-md bg-gray-800 py-1.5 text-xs font-medium hover:bg-gray-700 transition"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Node
                </button>
                <button
                  onClick={removeCurveWaypoint}
                  disabled={curvePoints.length <= 4}
                  className="flex flex-1 items-center justify-center gap-1 rounded-md bg-gray-800 py-1.5 text-xs font-medium hover:bg-gray-700 disabled:opacity-40 transition"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </button>
              </div>
            </div>

            {/* Placement Tool Palette */}
            <div className="flex flex-col gap-2 rounded-xl border border-gray-800 bg-[#161828] p-3.5">
              <span className="text-xs font-bold uppercase tracking-wider text-yellow-400">Place Obstacles</span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => setSelectedTool('curve')}
                  className={`flex items-center gap-1.5 rounded-lg border p-2 text-xs font-medium transition ${
                    selectedTool === 'curve'
                      ? 'border-cyan-400 bg-cyan-950/50 text-cyan-300'
                      : 'border-gray-800 bg-gray-900 text-gray-400'
                  }`}
                >
                  <CircleDot className="h-3.5 w-3.5 text-cyan-400" />
                  Curve Node
                </button>
                <button
                  onClick={() => setSelectedTool('boost_pad')}
                  className={`flex items-center gap-1.5 rounded-lg border p-2 text-xs font-medium transition ${
                    selectedTool === 'boost_pad'
                      ? 'border-cyan-400 bg-cyan-950/50 text-cyan-300'
                      : 'border-gray-800 bg-gray-900 text-gray-400'
                  }`}
                >
                  <Zap className="h-3.5 w-3.5 text-cyan-400" />
                  Turbo Pad
                </button>
                <button
                  onClick={() => setSelectedTool('oil_slick')}
                  className={`flex items-center gap-1.5 rounded-lg border p-2 text-xs font-medium transition ${
                    selectedTool === 'oil_slick'
                      ? 'border-purple-400 bg-purple-950/50 text-purple-300'
                      : 'border-gray-800 bg-gray-900 text-gray-400'
                  }`}
                >
                  <CircleDot className="h-3.5 w-3.5 text-purple-400" />
                  Oil Slick
                </button>
                <button
                  onClick={() => setSelectedTool('chicane')}
                  className={`flex items-center gap-1.5 rounded-lg border p-2 text-xs font-medium transition ${
                    selectedTool === 'chicane'
                      ? 'border-red-400 bg-red-950/50 text-red-300'
                      : 'border-gray-800 bg-gray-900 text-gray-400'
                  }`}
                >
                  <ShieldAlert className="h-3.5 w-3.5 text-red-400" />
                  Chicane
                </button>
              </div>

              {selectedTool !== 'curve' && (
                <div className="mt-2 flex items-center justify-between border-t border-gray-800 pt-2">
                  <span className="text-[11px] text-gray-400">Lane:</span>
                  <div className="flex gap-1">
                    {[-1, 0, 1].map((lane) => (
                      <button
                        key={lane}
                        onClick={() => setSelectedLane(lane)}
                        className={`rounded px-2.5 py-1 text-[11px] font-bold ${
                          selectedLane === lane ? 'bg-cyan-500 text-black' : 'bg-gray-800 text-gray-400'
                        }`}
                      >
                        {lane === -1 ? 'Left' : lane === 0 ? 'Center' : 'Right'}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Placed Obstacles List */}
            <div className="flex flex-1 flex-col gap-2 rounded-xl border border-gray-800 bg-[#161828] p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-300">Placed Items</span>
                <span className="text-[11px] text-gray-400">{obstacles.length}</span>
              </div>
              <div className="max-h-40 flex-1 overflow-y-auto flex flex-col gap-1.5">
                {obstacles.length === 0 ? (
                  <div className="py-4 text-center text-xs text-gray-500">No obstacles placed yet</div>
                ) : (
                  obstacles.map((obs) => (
                    <div
                      key={obs.id}
                      className="flex items-center justify-between rounded-lg bg-gray-900/80 px-2.5 py-1.5 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-gray-200 capitalize">
                          {obs.type.replace('_', ' ')}
                        </span>
                        <span className="text-[10px] text-gray-500">
                          {Math.round(obs.progress * 100)}% · {obs.lane === -1 ? 'L' : obs.lane === 0 ? 'C' : 'R'}
                        </span>
                      </div>
                      <button
                        onClick={() => setObstacles((prev) => prev.filter((o) => o.id !== obs.id))}
                        className="text-gray-500 hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Import / Export JSON */}
            <div className="flex gap-2">
              <button
                onClick={handleExportJson}
                className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-gray-700 bg-gray-800/80 py-2 text-xs font-medium hover:bg-gray-700 transition"
              >
                <Download className="h-3.5 w-3.5" /> Export JSON
              </button>
              <label className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg border border-gray-700 bg-gray-800/80 py-2 text-xs font-medium hover:bg-gray-700 transition">
                <Upload className="h-3.5 w-3.5" /> Import JSON
                <input type="file" accept=".json" onChange={handleImportJson} className="hidden" />
              </label>
            </div>
          </div>
        </div>
      ) : (
        /* Saved Tracks Library Tab */
        <div className="flex-1 overflow-y-auto p-6 max-w-4xl mx-auto w-full">
          <h2 className="text-xl font-bold mb-4">Saved Custom Tracks</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Presets */}
            {DEFAULT_TRACKS.map((t) => (
              <div
                key={t.id}
                className="flex flex-col justify-between rounded-xl border border-gray-800 bg-[#141624] p-4 shadow-lg hover:border-cyan-500/50 transition"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-cyan-400">{t.name}</span>
                    <span className="rounded bg-cyan-950 px-2 py-0.5 text-[10px] text-cyan-300 font-semibold uppercase">
                      Preset
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-gray-400">{t.description}</p>
                  <div className="mt-3 flex gap-3 text-xs text-gray-500">
                    <span>{t.lengthMeters}m</span>
                    <span>{t.laps} {t.laps === 1 ? 'lap' : 'laps'}</span>
                    <span>{t.obstacles.length} hazards</span>
                  </div>
                </div>

                <div className="mt-4 flex gap-2">
                  <button
                    onClick={() => handleLoadTrack(t)}
                    className="flex-1 rounded-lg bg-gray-800 py-1.5 text-xs font-medium hover:bg-gray-700"
                  >
                    Edit in Architect
                  </button>
                  <button
                    onClick={() => onTestDrive(t)}
                    className="flex-1 rounded-lg bg-cyan-500 py-1.5 text-xs font-bold text-black hover:bg-cyan-400"
                  >
                    Race Track
                  </button>
                </div>
              </div>
            ))}

            {/* Custom User Tracks */}
            {savedTracks.map((t) => (
              <div
                key={t.id}
                className="flex flex-col justify-between rounded-xl border border-pink-900/40 bg-[#161226] p-4 shadow-lg hover:border-pink-500 transition"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-pink-400">{t.name}</span>
                    <span className="rounded bg-pink-950 px-2 py-0.5 text-[10px] text-pink-300 font-semibold uppercase">
                      Custom
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-gray-400">{t.description}</p>
                  <div className="mt-3 flex gap-3 text-xs text-gray-500">
                    <span>{t.lengthMeters}m</span>
                    <span>{t.laps} {t.laps === 1 ? 'lap' : 'laps'}</span>
                    <span>{t.obstacles?.length || 0} hazards</span>
                  </div>
                </div>

                <div className="mt-4 flex gap-2">
                  <button
                    onClick={() => handleLoadTrack(t)}
                    className="flex-1 rounded-lg bg-gray-800 py-1.5 text-xs font-medium hover:bg-gray-700"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => onTestDrive(t)}
                    className="flex-1 rounded-lg bg-pink-600 py-1.5 text-xs font-bold text-white hover:bg-pink-500"
                  >
                    Race
                  </button>
                  <button
                    onClick={() => handleDeleteSavedTrack(t.id)}
                    className="rounded-lg bg-red-950/60 p-2 text-red-400 hover:bg-red-900"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
