import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { 
  MapContainer, 
  TileLayer, 
  Marker, 
  Polyline, 
  useMapEvents,
  Popup,
  CircleMarker
} from 'react-leaflet';
import L from 'leaflet';
import { 
  Activity, 
  AlertTriangle, 
  CheckCircle2, 
  Circle, 
  Droplets, 
  Layers, 
  Map as MapIcon, 
  MousePointer2, 
  Plus, 
  Settings, 
  Smartphone, 
  Zap,
  Waves,
  Navigation,
  Bell,
  BarChart3,
  ClipboardList,
  Search,
  X,
  Save,
  Trash2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer 
} from 'recharts';
import { cn } from './lib/utils';
import { NetworkNode, NetworkPipe, Alert, NodeType } from './types';

// --- Icons and Markers ---
const reservoirIcon = new L.DivIcon({
  className: 'custom-div-icon',
  html: `<div class="w-8 h-8 bg-blue-500 rounded-lg flex items-center justify-center border-2 border-white shadow-lg"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg></div>`,
  iconSize: [32, 32],
  iconAnchor: [16, 16],
});

const junctionIcon = new L.DivIcon({
  className: 'custom-div-icon',
  html: `<div class="w-4 h-4 bg-slate-400 rounded-full border-2 border-slate-800 shadow-sm"></div>`,
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

// --- Mock Data ---
const INITIAL_NODES: NetworkNode[] = [
  { id: '1', lat: 20.5888, lng: -100.3899, type: 'reservoir', elevation: 1850, pressure: 45, name: 'Reservorio Central' },
  { id: '2', lat: 20.5920, lng: -100.3850, type: 'junction', elevation: 1845, pressure: 38, name: 'Nodo A-1' },
  { id: '3', lat: 20.5850, lng: -100.3820, type: 'junction', elevation: 1842, pressure: 12, name: 'Nodo B-2' }, // Low pressure
];

const INITIAL_PIPES: NetworkPipe[] = [
  { id: 'p1', fromNodeId: '1', toNodeId: '2', diameter: 250, roughness: 120, flow: 15.5, status: 'active' },
  { id: 'p2', fromNodeId: '2', toNodeId: '3', diameter: 150, roughness: 110, flow: 8.2, status: 'leak' },
];

const TELEMETRY_DATA = [
  { time: '08:00', pressure: 42, flow: 12 },
  { time: '10:00', pressure: 38, flow: 15 },
  { time: '12:00', pressure: 35, flow: 18 },
  { time: '14:00', pressure: 12, flow: 22 }, // Drop
  { time: '16:00', pressure: 15, flow: 20 },
  { time: '18:00', pressure: 18, flow: 16 },
];

// --- Components ---

const MapEvents = ({ onMapClick, onMouseMove, onRightClick }: { onMapClick: (e: L.LeafletMouseEvent) => void, onMouseMove: (e: L.LeafletMouseEvent) => void, onRightClick: (e: L.LeafletMouseEvent) => void }) => {
  useMapEvents({
    click: onMapClick,
    mousemove: onMouseMove,
    contextmenu: onRightClick,
  });
  return null;
};

export default function App() {
  const [nodes, setNodes] = useState<NetworkNode[]>(INITIAL_NODES);
  const [pipes, setPipes] = useState<NetworkPipe[]>(INITIAL_PIPES);
  const [selectedElement, setSelectedElement] = useState<{ type: 'node' | 'pipe', id: string } | null>(null);
  const [tool, setTool] = useState<'select' | 'node' | 'reservoir' | 'pipe'>('select');
  const [pipeStartNode, setPipeStartNode] = useState<string | null>(null);
  const [mousePos, setMousePos] = useState<L.LatLng | null>(null);
  const [alerts, setAlerts] = useState<Alert[]>([
    { id: 'a1', type: 'pressure', severity: 'high', message: 'Baja presión detectada en Nodo B-2', timestamp: new Date(), location: 'Sector Sur', resolved: false },
    { id: 'a2', type: 'leak', severity: 'medium', message: 'Posible fuga en Tubería P-2', timestamp: new Date(Date.now() - 3600000), location: 'Av. Constituyentes', resolved: false },
  ]);

  // --- Logic ---
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPipeStartNode(null);
        setTool('select');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const lowPressureNodes = nodes.filter(n => n.pressure < 20);
    const leakPipes = pipes.filter(p => p.status === 'leak');
    
    setAlerts(prev => {
      const newAlerts: Alert[] = [];
      
      lowPressureNodes.forEach(node => {
        if (!prev.some(a => a.id === `alert-node-${node.id}`)) {
          newAlerts.push({
            id: `alert-node-${node.id}`,
            type: 'pressure',
            severity: 'high',
            message: `Baja presión crítica en ${node.name}`,
            timestamp: new Date(),
            location: 'Sector Central',
            resolved: false
          });
        }
      });

      leakPipes.forEach(pipe => {
        if (!prev.some(a => a.id === `alert-pipe-${pipe.id}`)) {
          newAlerts.push({
            id: `alert-pipe-${pipe.id}`,
            type: 'leak',
            severity: 'medium',
            message: `Fuga detectada en Tubería ${pipe.id}`,
            timestamp: new Date(),
            location: 'Sector Norte',
            resolved: false
          });
        }
      });

      if (newAlerts.length === 0) return prev;
      return [...newAlerts, ...prev];
    });
  }, [nodes, pipes]);

  const handleMapClick = (e: L.LeafletMouseEvent) => {
    if (tool === 'node' || tool === 'reservoir') {
      const newNode: NetworkNode = {
        id: Math.random().toString(36).substr(2, 9),
        lat: e.latlng.lat,
        lng: e.latlng.lng,
        type: tool === 'reservoir' ? 'reservoir' : 'junction',
        elevation: 1840,
        pressure: 30,
        name: `Nuevo ${tool === 'reservoir' ? 'Reservorio' : 'Nodo'}`,
      };
      setNodes([...nodes, newNode]);
      setTool('select');
    } else if (tool === 'pipe') {
      // Create a new node and connect it
      const newNode: NetworkNode = {
        id: Math.random().toString(36).substr(2, 9),
        lat: e.latlng.lat,
        lng: e.latlng.lng,
        type: 'junction',
        elevation: 1840,
        pressure: 30,
        name: `Nodo ${nodes.length + 1}`,
      };
      
      setNodes(prev => [...prev, newNode]);
      
      if (pipeStartNode) {
        const newPipe: NetworkPipe = {
          id: `p${Math.random().toString(36).substr(2, 5)}`,
          fromNodeId: pipeStartNode,
          toNodeId: newNode.id,
          diameter: 200,
          roughness: 100,
          flow: 0,
          status: 'active',
        };
        setPipes(prev => [...prev, newPipe]);
      }
      
      setPipeStartNode(newNode.id);
    }
  };

  const handleNodeClick = (nodeId: string, e: L.LeafletMouseEvent) => {
    L.DomEvent.stopPropagation(e);
    if (tool === 'pipe') {
      if (!pipeStartNode) {
        setPipeStartNode(nodeId);
      } else if (pipeStartNode !== nodeId) {
        const newPipe: NetworkPipe = {
          id: `p${Math.random().toString(36).substr(2, 5)}`,
          fromNodeId: pipeStartNode,
          toNodeId: nodeId,
          diameter: 200,
          roughness: 100,
          flow: 0,
          status: 'active',
        };
        setPipes([...pipes, newPipe]);
        setPipeStartNode(nodeId); // Continue drawing from the clicked node
      }
    } else {
      setSelectedElement({ type: 'node', id: nodeId });
    }
  };

  const handleMouseMove = (e: L.LeafletMouseEvent) => {
    if (tool === 'pipe' && pipeStartNode) {
      setMousePos(e.latlng);
    } else {
      setMousePos(null);
    }
  };

  const handleRightClick = (e: L.LeafletMouseEvent) => {
    if (tool === 'pipe') {
      setPipeStartNode(null);
      setTool('select');
    }
  };

  const resolveAlert = (id: string) => {
    setAlerts(alerts.map(a => a.id === id ? { ...a, resolved: true } : a));
  };

  const selectedNodeData = selectedElement?.type === 'node' ? nodes.find(n => n.id === selectedElement.id) : null;
  const selectedPipeData = selectedElement?.type === 'pipe' ? pipes.find(p => p.id === selectedElement.id) : null;

  const startNodePos = useMemo(() => {
    if (!pipeStartNode) return null;
    const node = nodes.find(n => n.id === pipeStartNode);
    return node ? [node.lat, node.lng] as [number, number] : null;
  }, [pipeStartNode, nodes]);

  return (
    <div className="flex h-screen w-screen bg-slate-950 overflow-hidden font-sans">
      
      {/* --- LEFT PANEL: NETWORK EDITOR --- */}
      <div className={cn("relative flex-1 h-full border-r border-slate-800", tool !== 'select' && "drawing-mode")}>
        
        {/* Map Container */}
        <MapContainer 
          center={[20.5888, -100.3899]} 
          zoom={14} 
          className="h-full w-full"
          zoomControl={false}
        >
          <TileLayer
            url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
          />
          
          <MapEvents onMapClick={handleMapClick} onMouseMove={handleMouseMove} onRightClick={handleRightClick} />

          {/* Ghost Line while drawing pipe */}
          {tool === 'pipe' && startNodePos && mousePos && (
            <Polyline 
              positions={[startNodePos, [mousePos.lat, mousePos.lng]]}
              color="#3b82f6"
              weight={2}
              dashArray="5, 10"
              opacity={0.5}
            />
          )}

          {/* Render Pipes */}
          {pipes.map(pipe => {
            const from = nodes.find(n => n.id === pipe.fromNodeId);
            const to = nodes.find(n => n.id === pipe.toNodeId);
            if (!from || !to) return null;
            
            return (
              <Polyline 
                key={pipe.id}
                positions={[[from.lat, from.lng], [to.lat, to.lng]]}
                color={pipe.status === 'leak' ? '#ef4444' : '#3b82f6'}
                weight={pipe.diameter / 50}
                opacity={0.8}
                eventHandlers={{
                  click: (e) => {
                    L.DomEvent.stopPropagation(e);
                    setSelectedElement({ type: 'pipe', id: pipe.id });
                  }
                }}
              >
                <Popup>
                  <div className="text-slate-900 font-semibold">
                    Tubería {pipe.id}<br/>
                    Flujo: {pipe.flow} L/s
                  </div>
                </Popup>
              </Polyline>
            );
          })}

          {/* Render Nodes */}
          {nodes.map(node => (
            <Marker 
              key={node.id} 
              position={[node.lat, node.lng]} 
              icon={node.type === 'reservoir' ? reservoirIcon : junctionIcon}
              eventHandlers={{
                click: (e) => handleNodeClick(node.id, e as any)
              }}
            />
          ))}
        </MapContainer>

        {/* CAD Toolbar Overlay */}
        <div className="absolute top-6 left-6 z-[1000] flex flex-col gap-2">
          <div className="bg-slate-900/90 backdrop-blur-md border border-slate-700 p-1.5 rounded-xl shadow-2xl flex flex-col gap-1">
            <ToolButton 
              active={tool === 'select'} 
              onClick={() => setTool('select')} 
              icon={<MousePointer2 size={20} />} 
              label="Seleccionar" 
            />
            <div className="h-px bg-slate-800 mx-2 my-1" />
            <ToolButton 
              active={tool === 'node'} 
              onClick={() => setTool('node')} 
              icon={<Circle size={20} />} 
              label="Nodo" 
            />
            <ToolButton 
              active={tool === 'reservoir'} 
              onClick={() => setTool('reservoir')} 
              icon={<Waves size={20} />} 
              label="Reservorio" 
            />
            <ToolButton 
              active={tool === 'pipe'} 
              onClick={() => setTool('pipe')} 
              icon={<Activity size={20} />} 
              label="Tubería" 
            />
          </div>
          
          <div className="bg-slate-900/90 backdrop-blur-md border border-slate-700 p-1.5 rounded-xl shadow-2xl">
            <ToolButton 
              active={false} 
              onClick={() => {}} 
              icon={<Layers size={20} />} 
              label="Capas" 
            />
          </div>
        </div>

        {/* Data Panel Sidebar (Overlay) */}
        <AnimatePresence>
          {selectedElement && (
            <motion.div 
              initial={{ x: -400, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -400, opacity: 0 }}
              className="absolute top-6 right-6 bottom-6 w-80 z-[1000] bg-slate-900/95 backdrop-blur-xl border border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="p-4 border-bottom border-slate-800 flex justify-between items-center bg-slate-800/50">
                <h3 className="font-bold text-blue-400 flex items-center gap-2">
                  <Settings size={18} />
                  Propiedades
                </h3>
                <button onClick={() => setSelectedElement(null)} className="text-slate-400 hover:text-white">
                  <X size={20} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-6">
                {selectedNodeData && (
                  <>
                    <div className="space-y-1">
                      <label className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Identificador</label>
                      <input 
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm focus:border-blue-500 outline-none"
                        value={selectedNodeData.name}
                        onChange={(e) => setNodes(nodes.map(n => n.id === selectedNodeData.id ? { ...n, name: e.target.value } : n))}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Elevación (m)</label>
                        <input type="number" className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm" value={selectedNodeData.elevation} />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Presión (psi)</label>
                        <div className={cn("w-full bg-slate-950 border rounded-lg px-3 py-2 text-sm font-mono", selectedNodeData.pressure < 20 ? "border-red-900 text-red-400" : "border-slate-800 text-green-400")}>
                          {selectedNodeData.pressure}
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {selectedPipeData && (
                  <>
                    <div className="space-y-1">
                      <label className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Diámetro (mm)</label>
                      <input type="number" className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm" value={selectedPipeData.diameter} />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Rugosidad (C)</label>
                      <input type="number" className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm" value={selectedPipeData.roughness} />
                    </div>
                    <div className="p-4 bg-blue-500/10 border border-blue-500/20 rounded-xl">
                      <div className="text-[10px] uppercase tracking-wider text-blue-400 font-bold mb-1">Caudal Actual</div>
                      <div className="text-2xl font-mono text-blue-300">{selectedPipeData.flow} <span className="text-xs">L/s</span></div>
                    </div>
                  </>
                )}
              </div>

              <div className="p-4 border-t border-slate-800 flex gap-2">
                <button className="flex-1 bg-blue-600 hover:bg-blue-500 text-white py-2 rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition-colors">
                  <Save size={16} /> Guardar
                </button>
                <button 
                  onClick={() => {
                    if (selectedElement.id) {
                      if (selectedElement.type === 'node') setNodes(nodes.filter(n => n.id !== selectedElement.id));
                      else setPipes(pipes.filter(p => p.id !== selectedElement.id));
                    }
                    setSelectedElement(null);
                  }}
                  className="bg-slate-800 hover:bg-red-900/50 text-slate-400 hover:text-red-400 p-2 rounded-lg transition-colors"
                >
                  <Trash2 size={18} />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Map Legend */}
        <div className="absolute bottom-6 left-6 z-[1000] bg-slate-900/80 backdrop-blur-md border border-slate-800 px-4 py-2 rounded-full flex items-center gap-6 text-[10px] font-bold uppercase tracking-widest text-slate-400">
          <div className="flex items-center gap-2"><div className="w-2 h-2 bg-blue-500 rounded-full shadow-[0_0_8px_rgba(59,130,246,0.8)]" /> Reservorio</div>
          <div className="flex items-center gap-2"><div className="w-2 h-2 bg-slate-400 rounded-full" /> Nodo</div>
          <div className="flex items-center gap-2"><div className="w-4 h-0.5 bg-blue-500" /> Tubería</div>
          <div className="flex items-center gap-2"><div className="w-4 h-0.5 bg-red-500" /> Alerta Fuga</div>
        </div>
      </div>

      {/* --- RIGHT PANEL: MOBILE SIMULATOR --- */}
      <div className="w-[480px] h-full bg-slate-900 flex items-center justify-center p-8">
        
        {/* Phone Frame */}
        <div className="relative w-[320px] h-[640px] bg-black rounded-[3rem] phone-frame overflow-hidden flex flex-col">
          
          {/* Status Bar */}
          <div className="h-12 w-full flex justify-between items-center px-8 pt-4">
            <span className="text-xs font-bold text-white">9:41</span>
            <div className="flex gap-1.5">
              <div className="w-4 h-4 rounded-full bg-white/10 flex items-center justify-center"><Smartphone size={10} className="text-white" /></div>
              <div className="w-4 h-4 rounded-full bg-white/10 flex items-center justify-center"><Zap size={10} className="text-yellow-400" /></div>
            </div>
          </div>

          {/* Dynamic Island */}
          <div className="absolute top-3 left-1/2 -translate-x-1/2 w-24 h-6 bg-black rounded-full z-50" />

          {/* App Content */}
          <div className="flex-1 overflow-y-auto bg-slate-950 p-5 space-y-6">
            
            {/* Header */}
            <div className="flex justify-between items-center">
              <div>
                <h2 className="text-xl font-black text-white tracking-tight">Dashboard</h2>
                <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">Operador de Red</p>
              </div>
              <div className="relative">
                <Bell size={20} className="text-slate-400" />
                <div className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-slate-950" />
              </div>
            </div>

            {/* KPIs Grid */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-900 p-3 rounded-2xl border border-slate-800">
                <div className="flex items-center gap-2 text-blue-400 mb-1">
                  <Droplets size={14} />
                  <span className="text-[10px] font-bold uppercase">Flujo Total</span>
                </div>
                <div className="text-xl font-mono text-white">142.8 <span className="text-[10px] text-slate-500">L/s</span></div>
              </div>
              <div className="bg-slate-900 p-3 rounded-2xl border border-slate-800">
                <div className="flex items-center gap-2 text-green-400 mb-1">
                  <Activity size={14} />
                  <span className="text-[10px] font-bold uppercase">Presión Med.</span>
                </div>
                <div className="text-xl font-mono text-white">32.4 <span className="text-[10px] text-slate-500">psi</span></div>
              </div>
            </div>

            {/* Telemetry Chart */}
            <div className="bg-slate-900 p-4 rounded-2xl border border-slate-800 space-y-3">
              <div className="flex justify-between items-center">
                <h4 className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Tendencia de Presión</h4>
                <BarChart3 size={14} className="text-slate-500" />
              </div>
              <div className="h-32 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={TELEMETRY_DATA}>
                    <defs>
                      <linearGradient id="colorPres" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <Area type="monotone" dataKey="pressure" stroke="#3b82f6" fillOpacity={1} fill="url(#colorPres)" strokeWidth={2} />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: '8px', fontSize: '10px' }}
                      itemStyle={{ color: '#fff' }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Alerts Feed */}
            <div className="space-y-3">
              <h4 className="text-[10px] font-bold uppercase tracking-widest text-slate-400 flex items-center gap-2">
                <AlertTriangle size={12} className="text-red-500" />
                Alertas Activas
              </h4>
              <div className="space-y-2">
                <AnimatePresence>
                  {alerts.filter(a => !a.resolved).map(alert => (
                    <motion.div 
                      key={alert.id}
                      initial={{ x: 50, opacity: 0 }}
                      animate={{ x: 0, opacity: 1 }}
                      exit={{ x: -100, opacity: 0 }}
                      className={cn(
                        "p-3 rounded-2xl border flex gap-3 items-start",
                        alert.severity === 'high' ? "bg-red-500/10 border-red-500/20" : "bg-orange-500/10 border-orange-500/20"
                      )}
                    >
                      <div className={cn("p-2 rounded-xl mt-0.5", alert.severity === 'high' ? "bg-red-500/20 text-red-500" : "bg-orange-500/20 text-orange-500")}>
                        <AlertTriangle size={16} />
                      </div>
                      <div className="flex-1">
                        <div className="flex justify-between items-center mb-0.5">
                          <span className="text-[10px] font-black uppercase tracking-tighter text-white">{alert.type}</span>
                          <span className="text-[8px] text-slate-500 font-bold">AHORA</span>
                        </div>
                        <p className="text-xs text-slate-300 leading-tight mb-2">{alert.message}</p>
                        <button 
                          onClick={() => resolveAlert(alert.id)}
                          className="w-full bg-white/5 hover:bg-white/10 text-white text-[10px] font-bold py-1.5 rounded-lg border border-white/10 transition-colors flex items-center justify-center gap-1.5"
                        >
                          <CheckCircle2 size={12} /> Resolver Incidente
                        </button>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </div>

            {/* Work Orders */}
            <div className="space-y-3">
              <h4 className="text-[10px] font-bold uppercase tracking-widest text-slate-400 flex items-center gap-2">
                <ClipboardList size={12} className="text-blue-500" />
                Órdenes de Trabajo
              </h4>
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center gap-4">
                <div className="w-10 h-10 bg-blue-500/20 rounded-xl flex items-center justify-center text-blue-400">
                  <Navigation size={20} />
                </div>
                <div className="flex-1">
                  <div className="text-xs font-bold text-white">Mantenimiento Preventivo</div>
                  <div className="text-[10px] text-slate-500">Válvula Sector 4 • 14:00</div>
                </div>
                <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse" />
              </div>
            </div>

          </div>

          {/* Tab Bar */}
          <div className="h-16 bg-slate-900/80 backdrop-blur-md border-t border-slate-800 flex justify-around items-center px-4">
            <TabItem active icon={<MapIcon size={20} />} />
            <TabItem icon={<Activity size={20} />} />
            <TabItem icon={<Plus size={24} className="text-blue-500" />} />
            <TabItem icon={<Search size={20} />} />
            <TabItem icon={<Settings size={20} />} />
          </div>

          {/* Home Indicator */}
          <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 w-32 h-1 bg-white/20 rounded-full" />
        </div>

      </div>
    </div>
  );
}

function ToolButton({ active, onClick, icon, label }: { active: boolean, onClick: () => void, icon: React.ReactNode, label: string }) {
  return (
    <button 
      onClick={onClick}
      className={cn(
        "group relative p-2.5 rounded-lg transition-all duration-200 flex items-center justify-center",
        active 
          ? "bg-blue-600 text-white shadow-[0_0_15px_rgba(37,99,235,0.4)]" 
          : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
      )}
    >
      {icon}
      <div className="absolute left-full ml-3 px-2 py-1 bg-slate-800 text-white text-[10px] font-bold rounded opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity whitespace-nowrap border border-slate-700 z-[2000]">
        {label}
      </div>
    </button>
  );
}

function TabItem({ icon, active = false }: { icon: React.ReactNode, active?: boolean }) {
  return (
    <div className={cn(
      "p-2 transition-colors",
      active ? "text-blue-500" : "text-slate-500 hover:text-slate-300"
    )}>
      {icon}
    </div>
  );
}
