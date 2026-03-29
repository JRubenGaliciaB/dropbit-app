export type NodeType = 'junction' | 'reservoir' | 'pump' | 'valve';

export interface NetworkNode {
  id: string;
  lat: number;
  lng: number;
  type: NodeType;
  elevation: number;
  pressure: number;
  name: string;
}

export interface NetworkPipe {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  diameter: number;
  roughness: number;
  flow: number;
  status: 'active' | 'leak' | 'closed';
}

export interface Alert {
  id: string;
  type: 'pressure' | 'leak' | 'maintenance';
  severity: 'low' | 'medium' | 'high';
  message: string;
  timestamp: Date;
  location: string;
  resolved: boolean;
}
