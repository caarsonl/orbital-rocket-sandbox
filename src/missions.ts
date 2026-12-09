export interface ContractDef {
  id: string;
  title: string;
  description: string;
  icon: string;
  rewardCash: number;
  rewardScience: number;
  stars: number;
}

export const CONTRACTS: ContractDef[] = [
  {
    id: 'liftoff',
    title: 'First Liftoff',
    description: 'Clear the launchpad and climb above 100 m.',
    icon: '🚀',
    rewardCash: 2500,
    rewardScience: 10,
    stars: 1
  },
  {
    id: 'mach1',
    title: 'Break the Sound Barrier',
    description: 'Exceed Mach 1 (340 m/s) inside Earth’s atmosphere.',
    icon: '💨',
    rewardCash: 3500,
    rewardScience: 15,
    stars: 1
  },
  {
    id: 'space',
    title: 'Karman Line',
    description: 'Exit Earth’s atmosphere above 7,000 m.',
    icon: '✨',
    rewardCash: 5000,
    rewardScience: 25,
    stars: 1
  },
  {
    id: 'earth_orbit',
    title: 'Stable Earth Orbit',
    description: 'Achieve a closed Earth orbit with Periapsis > 7 km.',
    icon: '🛰️',
    rewardCash: 10000,
    rewardScience: 50,
    stars: 2
  },
  {
    id: 'safe_landing',
    title: 'Safe Earth Recovery',
    description: 'Return from > 500 m and land or splash down safely on Earth.',
    icon: '🪂',
    rewardCash: 8000,
    rewardScience: 40,
    stars: 2
  },
  {
    id: 'science_exp',
    title: 'Orbital Science',
    description: 'Run a Science Lab experiment while in space.',
    icon: '🧪',
    rewardCash: 9000,
    rewardScience: 80,
    stars: 2
  },
  {
    id: 'iss_dock',
    title: 'Orbital Rendezvous & Dock',
    description: 'Dock with the ISS Space Station or another orbiting craft.',
    icon: '🔗',
    rewardCash: 18000,
    rewardScience: 100,
    stars: 3
  },
  {
    id: 'moon_soi',
    title: 'Lunar Encounter',
    description: 'Enter the Sphere of Influence of Luna.',
    icon: '🌔',
    rewardCash: 14000,
    rewardScience: 70,
    stars: 2
  },
  {
    id: 'moon_orbit',
    title: 'Lunar Orbit',
    description: 'Capture into a closed orbit around Luna.',
    icon: '🛸',
    rewardCash: 16000,
    rewardScience: 90,
    stars: 2
  },
  {
    id: 'moon_landing',
    title: 'One Small Step',
    description: 'Land safely on the surface of Luna.',
    icon: '🌕',
    rewardCash: 25000,
    rewardScience: 150,
    stars: 3
  },
  {
    id: 'heliocentric',
    title: 'Interplanetary Pioneer',
    description: 'Escape Earth’s SOI into Solar orbit.',
    icon: '☀️',
    rewardCash: 22000,
    rewardScience: 120,
    stars: 2
  },
  {
    id: 'mars_landing',
    title: 'Red Planet Touchdown',
    description: 'Enter Mars SOI and land safely on Mars.',
    icon: '🔴',
    rewardCash: 50000,
    rewardScience: 300,
    stars: 3
  },
  {
    id: 'outer_planet',
    title: 'Outer System Explorer',
    description: 'Reach Jupiter, Saturn, Uranus, or Neptune SOI.',
    icon: '🪐',
    rewardCash: 60000,
    rewardScience: 350,
    stars: 3
  }
];

export type PlayMode = 'SANDBOX' | 'CONTRACTS';

interface CareerSave {
  playMode: PlayMode;
  cash: number;
  science: number;
  completed: string[];
  scienceDoneAt: string[];
}

const STORAGE_KEY = 'orbital_sandbox_career_v3';

export class CareerManager {
  public playMode: PlayMode = 'SANDBOX';
  public cash = 25000;
  public science = 0;
  private completed = new Set<string>();
  private scienceDoneAt = new Set<string>();
  private onUnlock: (c: ContractDef) => void;

  constructor(onUnlock: (c: ContractDef) => void) {
    this.onUnlock = onUnlock;
    this.load();
  }

  private load(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<CareerSave>;
      if (parsed.playMode === 'SANDBOX' || parsed.playMode === 'CONTRACTS') {
        this.playMode = parsed.playMode;
      }
      if (typeof parsed.cash === 'number') this.cash = parsed.cash;
      if (typeof parsed.science === 'number') this.science = parsed.science;
      if (Array.isArray(parsed.completed)) {
        for (const id of parsed.completed) this.completed.add(id);
      }
      if (Array.isArray(parsed.scienceDoneAt)) {
        for (const k of parsed.scienceDoneAt) this.scienceDoneAt.add(k);
      }
    } catch {}
  }

  private save(): void {
    try {
      const payload: CareerSave = {
        playMode: this.playMode,
        cash: this.cash,
        science: this.science,
        completed: Array.from(this.completed),
        scienceDoneAt: Array.from(this.scienceDoneAt)
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {}
  }

  public setPlayMode(mode: PlayMode): void {
    this.playMode = mode;
    this.save();
  }

  public unlock(id: string): void {
    if (this.completed.has(id)) return;
    const def = CONTRACTS.find((c) => c.id === id);
    if (!def) return;
    this.completed.add(id);
    this.cash += def.rewardCash;
    this.science += def.rewardScience;
    this.save();
    this.onUnlock(def);
  }

  public recordScienceExperiment(key: string, sciGain: number): boolean {
    if (this.scienceDoneAt.has(key)) return false;
    this.scienceDoneAt.add(key);
    this.science += sciGain;
    this.cash += sciGain * 40;
    this.save();
    return true;
  }

  public isCompleted(id: string): boolean {
    return this.completed.has(id);
  }

  public getProgress(): { done: number; total: number; stars: number; maxStars: number } {
    let stars = 0;
    let maxStars = 0;
    for (const c of CONTRACTS) {
      maxStars += c.stars;
      if (this.completed.has(c.id)) stars += c.stars;
    }
    return { done: this.completed.size, total: CONTRACTS.length, stars, maxStars };
  }

  public reset(): void {
    this.cash = 25000;
    this.science = 0;
    this.completed.clear();
    this.scienceDoneAt.clear();
    this.save();
  }
}
