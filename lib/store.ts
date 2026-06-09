import fs from "fs";
import path from "path";

const DATA_DIR = path.join(process.cwd(), "data");
const HISTORY_FILE = path.join(DATA_DIR, "historia.json");

export interface Uutinen {
  otsikko: string;
  linkki: string;
  aika: string;
  kuvaus?: string;
  kategoria?: string;
}

export interface LahdeData {
  id: string;
  nimi: string;
  vari: string;
  logo: string;
  tyyppi: string;
  uutiset: Uutinen[];
}

export interface Snapshot {
  pvm: string; // YYYY-MM-DD
  aika: string; // HH:MM
  timestamp: number;
  data: LahdeData[];
}

type Historia = Record<string, Snapshot[]>;

function lueHistoria(): Historia {
  if (!fs.existsSync(HISTORY_FILE)) return {};
  try {
    return JSON.parse(fs.readFileSync(HISTORY_FILE, "utf-8"));
  } catch {
    return {};
  }
}

export function tallenna(data: LahdeData[]) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const historia = lueHistoria();
  const nyt = new Date();
  const pvm = nyt.toISOString().slice(0, 10);
  const aika = nyt.toLocaleTimeString("fi-FI", { hour: "2-digit", minute: "2-digit" });

  const snapshot: Snapshot = { pvm, aika, timestamp: Date.now(), data };

  if (!historia[pvm]) historia[pvm] = [];

  // Tallenna max 1 per 15 min per päivä
  const viimeisin = historia[pvm].at(-1);
  if (!viimeisin || Date.now() - viimeisin.timestamp > 14 * 60 * 1000) {
    historia[pvm].push(snapshot);
    // Pidä vain 30 päivää
    const pvmat = Object.keys(historia).sort();
    while (pvmat.length > 30) {
      delete historia[pvmat.shift()!];
    }
    fs.writeFileSync(HISTORY_FILE, JSON.stringify(historia));
  }
}

export function haeHistoriaPaivamaarat(): string[] {
  return Object.keys(lueHistoria()).sort().reverse();
}

export function haeSnapshotit(pvm: string): Snapshot[] {
  return lueHistoria()[pvm] ?? [];
}
