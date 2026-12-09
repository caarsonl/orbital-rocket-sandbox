export interface MissionDef {
  id: string;
  title: string;
  description: string;
  icon: string;
}

export const MISSIONS: MissionDef[] = [
  {
    id: 'liftoff',
    title: 'First Liftoff',
    description: 'Clear the launchpad and climb above 100 m.',
    icon: '🚀'
  },
  {
    id: 'space',
    title: 'Karman Line',
    description: 'Exit Earth’s atmosphere above 7,000 m altitude.',
    icon: '✨'
  },
  {
    id: 'earth_orbit',
    title: 'Stable Earth Orbit',
    description: 'Achieve a closed Earth orbit with Periapsis > 7 km.',
    icon: '🛰️'
  },
  {
    id: 'safe_landing',
    title: 'Safe Touchdown',
    description: 'Return from flight (> 500 m) and land safely on Earth.',
    icon: '🪂'
  },
  {
    id: 'moon_soi',
    title: 'Lunar Encounter',
    description: 'Enter the Sphere of Influence of Luna (Moon).',
    icon: '🌔'
  },
  {
    id: 'moon_orbit',
    title: 'Lunar Orbit',
    description: 'Capture into a closed orbit around Luna (Pe > 500 m).',
    icon: '🛸'
  },
  {
    id: 'moon_landing',
    title: 'One Small Step',
    description: 'Land safely on the surface of Luna.',
    icon: '🌕'
  }
];

const STORAGE_KEY = 'orbital_sandbox_missions_v2';

export class MissionTracker {
  private completed = new Set<string>();
  private onUnlock: (mission: MissionDef) => void;

  constructor(onUnlock: (mission: MissionDef) => void) {
    this.onUnlock = onUnlock;
    this.load();
  }

  private load(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const arr = JSON.parse(raw) as string[];
        if (Array.isArray(arr)) {
          for (const id of arr) this.completed.add(id);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }

  private save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(this.completed)));
    } catch {
      // Ignore
    }
  }

  public unlock(id: string): void {
    if (this.completed.has(id)) return;
    const def = MISSIONS.find((m) => m.id === id);
    if (!def) return;
    this.completed.add(id);
    this.save();
    this.onUnlock(def);
  }

  public isCompleted(id: string): boolean {
    return this.completed.has(id);
  }

  public getProgress(): { done: number; total: number } {
    return { done: this.completed.size, total: MISSIONS.length };
  }

  public reset(): void {
    this.completed.clear();
    this.save();
  }
}
