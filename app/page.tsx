"use client";

import { useEffect, useState, useMemo } from "react";
import Image from "next/image";

interface Uutinen {
  otsikko: string;
  linkki: string;
  aika: string;
  kuvaus?: string;
  kategoria?: string;
}

const KATEGORIA_META: Record<string, { emoji: string; nimi: string }> = {
  kotimaa:     { emoji: "🏠", nimi: "Kotimaa" },
  ulkomaat:    { emoji: "🌍", nimi: "Ulkomaat" },
  politiikka:  { emoji: "🏛️", nimi: "Politiikka" },
  talous:      { emoji: "💰", nimi: "Talous" },
  urheilu:     { emoji: "⚽", nimi: "Urheilu" },
  turvallisuus:{ emoji: "🛡️", nimi: "Turvallisuus" },
  teknologia:  { emoji: "💻", nimi: "Teknologia" },
  terveys:     { emoji: "❤️", nimi: "Terveys" },
  muut:        { emoji: "📌", nimi: "Muut" },
};

interface Lahde {
  id: string;
  nimi: string;
  vari: string;
  logo: string;
  tyyppi: string;
  uutiset: Uutinen[];
}

interface Snapshot {
  pvm: string;
  aika: string;
  timestamp: number;
  data: Lahde[];
}

function formatAika(pubDate: string) {
  if (!pubDate) return "";
  const d = new Date(pubDate);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("fi-FI", { hour: "2-digit", minute: "2-digit" });
}

function formatPvm(iso: string) {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("fi-FI", { weekday: "short", day: "numeric", month: "numeric" });
}

function tanaanIso() {
  return new Date().toISOString().slice(0, 10);
}

const TYHJA_AKTIIVISET = new Set<string>();

export default function Home() {
  const [data, setData] = useState<Lahde[]>([]);
  const [ladataan, setLadataan] = useState(true);
  const [paivitetty, setPaivitetty] = useState("");
  const [haku, setHaku] = useState("");
  const [aktiiviset, setAktiiviset] = useState<Set<string>>(TYHJA_AKTIIVISET);
  const [luetut, setLuetut] = useState<Set<string>>(new Set());
  const [tallennetut, setTallennetut] = useState<Set<string>>(new Set());
  const [darkMode, setDarkMode] = useState(false);

  // Historia
  const [pvmat, setPvmat] = useState<string[]>([]);
  const [valittuPvm, setValittuPvm] = useState<string>("tanaan");
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [valittuSnapshot, setValittuSnapshot] = useState<string>("");
  const [historiaAuki, setHistoriaAuki] = useState(false);

  // Lataa luetut ja tallennetut localStoragesta
  useEffect(() => {
    const l = JSON.parse(localStorage.getItem("luetut") ?? "[]");
    const t = JSON.parse(localStorage.getItem("tallennetut") ?? "[]");
    setLuetut(new Set(l));
    setTallennetut(new Set(t));
  }, []);

  async function haeLive() {
    setLadataan(true);
    try {
      const res = await fetch("/api/uutiset");
      const json: Lahde[] = await res.json();
      setData(json);
      setAktiiviset(new Set(json.map((l) => l.id)));
      setPaivitetty(new Date().toLocaleTimeString("fi-FI", { hour: "2-digit", minute: "2-digit" }));
    } finally {
      setLadataan(false);
    }
  }

  async function haeHistoriaPvmat() {
    const res = await fetch("/api/historia");
    const json: string[] = await res.json();
    setPvmat(json);
  }

  async function valitsePvm(pvm: string) {
    if (pvm === "tanaan") {
      setValittuPvm("tanaan");
      setHistoriaAuki(false);
      haeLive();
      return;
    }
    setValittuPvm(pvm);
    setHistoriaAuki(false);
    setLadataan(true);
    try {
      const res = await fetch(`/api/historia?pvm=${pvm}`);
      const json: Snapshot[] = await res.json();
      setSnapshots(json);
      if (json.length > 0) {
        const viimeisin = json[json.length - 1];
        setValittuSnapshot(String(viimeisin.timestamp));
        setData(viimeisin.data);
        setAktiiviset(new Set(viimeisin.data.map((l) => l.id)));
      }
    } finally {
      setLadataan(false);
    }
  }

  function valitseSnapshot(ts: string) {
    const s = snapshots.find((s) => String(s.timestamp) === ts);
    if (s) {
      setValittuSnapshot(ts);
      setData(s.data);
    }
  }

  useEffect(() => {
    haeLive();
    haeHistoriaPvmat();
    const interval = setInterval(() => {
      if (valittuPvm === "tanaan") haeLive();
    }, 15 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  function toggleLahde(id: string) {
    setAktiiviset((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        if (next.size === 1) return prev;
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function merkitseluetuksi(linkki: string) {
    setLuetut((prev) => {
      const next = new Set(prev);
      next.add(linkki);
      localStorage.setItem("luetut", JSON.stringify([...next]));
      return next;
    });
  }

  function toggleTallennettu(linkki: string, e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    setTallennetut((prev) => {
      const next = new Set(prev);
      if (next.has(linkki)) next.delete(linkki);
      else next.add(linkki);
      localStorage.setItem("tallennetut", JSON.stringify([...next]));
      return next;
    });
  }

  const [naytaTallennetut, setNaytaTallennetut] = useState(false);
  const [valittuKategoria, setValittuKategoria] = useState<string | null>(null);

  const naytettava = useMemo(() => {
    return data
      .filter((l) => aktiiviset.has(l.id))
      .map((l) => ({
        ...l,
        uutiset: l.uutiset.filter((u) => {
          if (haku && !u.otsikko.toLowerCase().includes(haku.toLowerCase())) return false;
          if (valittuKategoria && (u.kategoria ?? "muut") !== valittuKategoria) return false;
          return true;
        }),
      }))
      .filter((l) => l.uutiset.length > 0);
  }, [data, aktiiviset, haku, valittuKategoria]);

  const tallennetutUutiset = useMemo(() => {
    return data.flatMap((l) =>
      l.uutiset
        .filter((u) => tallennetut.has(u.linkki))
        .map((u) => ({ ...u, lahde: l }))
    );
  }, [data, tallennetut]);

  const kategoriaMaarat = useMemo(() => {
    const laskuri: Record<string, number> = {};
    data.forEach((l) => {
      if (!aktiiviset.has(l.id)) return;
      l.uutiset.forEach((u) => {
        const k = u.kategoria ?? "muut";
        laskuri[k] = (laskuri[k] ?? 0) + 1;
      });
    });
    return laskuri;
  }, [data, aktiiviset]);

  const bg = darkMode ? "bg-gray-950" : "bg-gradient-to-br from-slate-100 via-blue-50 to-indigo-50";
  const headerBg = darkMode ? "bg-gray-900 border-gray-800" : "bg-white/80 backdrop-blur border-gray-200";
  const cardBg = darkMode ? "bg-gray-900 border-gray-800" : "bg-white border-gray-100";
  const textPrimary = darkMode ? "text-gray-100" : "text-gray-900";
  const textMuted = darkMode ? "text-gray-400" : "text-gray-500";
  const inputBg = darkMode ? "bg-gray-800 text-gray-100 border-gray-700" : "bg-gray-50 text-gray-800 border-gray-200";
  const hoverBg = darkMode ? "hover:bg-gray-800" : "hover:bg-gray-50";
  const dividerColor = darkMode ? "divide-gray-800" : "divide-gray-50";

  return (
    <div className={`min-h-screen ${bg} transition-colors duration-300`}>
      {/* Header */}
      <header className={`${headerBg} border-b sticky top-0 z-20`}>
        <div className="max-w-7xl mx-auto px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="text-2xl">📰</span>
              <h1 className={`text-xl font-black tracking-tight ${textPrimary}`}>Uutiskooste</h1>
            </div>

            {/* Haku */}
            <div className="flex-1 max-w-xs">
              <input
                type="search"
                placeholder="Hae otsikoista…"
                value={haku}
                onChange={(e) => setHaku(e.target.value)}
                className={`w-full px-3 py-1.5 rounded-lg border text-sm ${inputBg} focus:outline-none focus:ring-2 focus:ring-blue-400`}
              />
            </div>

            <div className="flex items-center gap-2">
              {/* Tallennetut */}
              <button
                onClick={() => setNaytaTallennetut(!naytaTallennetut)}
                className={`relative px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${naytaTallennetut ? "bg-yellow-400 text-yellow-900" : darkMode ? "bg-gray-800 text-gray-300" : "bg-gray-100 text-gray-600"}`}
              >
                ★ {tallennetut.size > 0 && <span className="ml-1">{tallennetut.size}</span>}
              </button>

              {/* Dark mode */}
              <button
                onClick={() => setDarkMode(!darkMode)}
                className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${darkMode ? "bg-yellow-400 text-yellow-900" : "bg-gray-100 text-gray-600"}`}
              >
                {darkMode ? "☀️" : "🌙"}
              </button>

              {/* Päivitä */}
              {valittuPvm === "tanaan" && (
                <button
                  onClick={haeLive}
                  disabled={ladataan}
                  className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-500 disabled:opacity-50 transition-colors"
                >
                  {ladataan ? "⟳" : "Päivitä"}
                </button>
              )}

              {paivitetty && (
                <span className={`text-xs ${textMuted} hidden sm:block`}>klo {paivitetty}</span>
              )}
            </div>
          </div>

          {/* Navigaatiopalkki: lähteet + historia */}
          <div className="mt-3 flex items-center gap-2 flex-wrap">
            {/* Lähdefilterit */}
            {data.map((lahde) => (
              <button
                key={lahde.id}
                onClick={() => toggleLahde(lahde.id)}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border-2 transition-all ${
                  aktiiviset.has(lahde.id)
                    ? "text-white shadow-sm scale-105"
                    : darkMode
                    ? "bg-gray-800 text-gray-500 border-gray-700"
                    : "bg-white text-gray-400 border-gray-200"
                }`}
                style={aktiiviset.has(lahde.id) ? { backgroundColor: lahde.vari, borderColor: lahde.vari } : {}}
              >
                <Image
                  src={lahde.logo}
                  alt=""
                  width={14}
                  height={14}
                  className="rounded-sm"
                  onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                  unoptimized
                />
                {lahde.nimi}
              </button>
            ))}

            <div className="ml-auto flex items-center gap-2">
              {/* Historia-valikko */}
              <div className="relative">
                <button
                  onClick={() => setHistoriaAuki(!historiaAuki)}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border-2 transition-all ${
                    valittuPvm !== "tanaan"
                      ? "bg-purple-600 text-white border-purple-600"
                      : darkMode
                      ? "bg-gray-800 text-gray-300 border-gray-700"
                      : "bg-white text-gray-600 border-gray-200 hover:border-gray-300"
                  }`}
                >
                  📅 {valittuPvm === "tanaan" ? "Tänään" : formatPvm(valittuPvm)}
                  <span className="ml-1">{historiaAuki ? "▲" : "▼"}</span>
                </button>

                {historiaAuki && (
                  <div className={`absolute right-0 mt-1 w-52 rounded-xl shadow-xl border z-30 overflow-hidden ${darkMode ? "bg-gray-900 border-gray-700" : "bg-white border-gray-100"}`}>
                    <button
                      onClick={() => valitsePvm("tanaan")}
                      className={`w-full text-left px-4 py-2.5 text-sm font-bold flex items-center gap-2 transition-colors ${hoverBg} ${valittuPvm === "tanaan" ? "text-blue-600" : textPrimary}`}
                    >
                      ⚡ Tänään (live)
                    </button>
                    {pvmat.filter((p) => p !== tanaanIso()).map((pvm) => (
                      <button
                        key={pvm}
                        onClick={() => valitsePvm(pvm)}
                        className={`w-full text-left px-4 py-2.5 text-sm transition-colors ${hoverBg} ${valittuPvm === pvm ? "text-purple-600 font-bold" : textMuted}`}
                      >
                        {formatPvm(pvm)} <span className="text-xs opacity-60">({pvm})</span>
                      </button>
                    ))}
                    {pvmat.length === 0 && (
                      <p className={`px-4 py-3 text-xs ${textMuted}`}>Ei historiaa vielä — historia kertyy käytön myötä.</p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Snapshot-valitsin (historianäkymässä) */}
          {valittuPvm !== "tanaan" && snapshots.length > 1 && (
            <div className="mt-2 flex items-center gap-2 flex-wrap">
              <span className={`text-xs ${textMuted}`}>Kellonaika:</span>
              {snapshots.map((s) => (
                <button
                  key={s.timestamp}
                  onClick={() => valitseSnapshot(String(s.timestamp))}
                  className={`px-2 py-0.5 rounded text-xs font-mono transition-colors ${
                    valittuSnapshot === String(s.timestamp)
                      ? "bg-purple-600 text-white"
                      : darkMode ? "bg-gray-800 text-gray-300" : "bg-gray-100 text-gray-600"
                  }`}
                >
                  {s.aika}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      {/* Kategoriafiltteri */}
      {Object.keys(kategoriaMaarat).length > 0 && (
        <div className={`border-b ${darkMode ? "border-gray-800 bg-gray-900/50" : "border-gray-100 bg-white/50"}`}>
          <div className="max-w-7xl mx-auto px-4 py-2 flex items-center gap-2 flex-wrap">
            <span className={`text-xs font-semibold ${textMuted} mr-1`}>Aihe:</span>
            <button
              onClick={() => setValittuKategoria(null)}
              className={`px-3 py-1 rounded-full text-xs font-bold transition-all ${
                valittuKategoria === null
                  ? "bg-gray-900 text-white"
                  : darkMode ? "bg-gray-800 text-gray-400 hover:text-gray-200" : "bg-gray-100 text-gray-500 hover:bg-gray-200"
              }`}
            >
              Kaikki
            </button>
            {Object.entries(kategoriaMaarat)
              .sort((a, b) => b[1] - a[1])
              .map(([kat, maara]) => {
                const meta = KATEGORIA_META[kat] ?? { emoji: "📌", nimi: kat };
                const aktiivinen = valittuKategoria === kat;
                return (
                  <button
                    key={kat}
                    onClick={() => setValittuKategoria(aktiivinen ? null : kat)}
                    className={`flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold transition-all ${
                      aktiivinen
                        ? "bg-indigo-600 text-white scale-105 shadow-sm"
                        : darkMode ? "bg-gray-800 text-gray-400 hover:text-gray-200" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                    }`}
                  >
                    <span>{meta.emoji}</span>
                    <span>{meta.nimi}</span>
                    <span className={`ml-0.5 ${aktiivinen ? "text-indigo-200" : textMuted}`}>{maara}</span>
                  </button>
                );
              })}
          </div>
        </div>
      )}

      <main className="max-w-7xl mx-auto px-4 py-6">
        {/* Tallennetut artikkelit */}
        {naytaTallennetut && (
          <div className={`mb-6 rounded-2xl border p-4 ${darkMode ? "bg-yellow-950/30 border-yellow-900" : "bg-yellow-50 border-yellow-200"}`}>
            <h2 className={`font-bold text-sm mb-3 flex items-center gap-2 ${darkMode ? "text-yellow-300" : "text-yellow-800"}`}>
              ★ Tallennetut artikkelit ({tallennetutUutiset.length})
            </h2>
            {tallennetutUutiset.length === 0 ? (
              <p className={`text-sm ${textMuted}`}>Ei tallennettuja. Klikkaa ★ artikkelin vieressä tallentaaksesi.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {tallennetutUutiset.map((u, i) => (
                  <a
                    key={i}
                    href={u.linkki}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`flex items-start gap-2 p-2 rounded-lg text-sm transition-colors ${hoverBg}`}
                    onClick={() => merkitseluetuksi(u.linkki)}
                  >
                    <span className="text-xs font-bold mt-0.5 min-w-[3rem]" style={{ color: u.lahde.vari }}>{u.lahde.nimi}</span>
                    <span className={`${luetut.has(u.linkki) ? "text-gray-400 line-through" : textPrimary}`}>{u.otsikko}</span>
                    <button
                      onClick={(e) => toggleTallennettu(u.linkki, e)}
                      className="ml-auto text-yellow-500 hover:text-yellow-700 text-sm shrink-0"
                    >★</button>
                  </a>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Uutisruudukko */}
        {ladataan && data.length === 0 ? (
          <div className={`flex justify-center items-center h-64 text-2xl ${textMuted}`}>⟳ Ladataan…</div>
        ) : naytettava.length === 0 ? (
          <div className={`flex flex-col justify-center items-center h-64 gap-2 ${textMuted}`}>
            <span className="text-3xl">🔍</span>
            <p className="text-sm">Ei tuloksia haulle &ldquo;{haku}&rdquo;</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {naytettava.map((lahde) => (
              <div
                key={lahde.id}
                className={`${cardBg} rounded-2xl shadow-sm border overflow-hidden transition-all hover:shadow-md`}
              >
                {/* Kortin otsikko */}
                <div
                  className="px-4 py-3 flex items-center gap-3"
                  style={{ background: `linear-gradient(135deg, ${lahde.vari}ee, ${lahde.vari}aa)` }}
                >
                  <div className="w-8 h-8 bg-white/20 rounded-lg flex items-center justify-center overflow-hidden shrink-0">
                    <Image
                      src={lahde.logo}
                      alt={lahde.nimi}
                      width={24}
                      height={24}
                      className="rounded"
                      onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                      unoptimized
                    />
                  </div>
                  <h2 className="text-white font-black text-sm tracking-wide drop-shadow">{lahde.nimi}</h2>
                  <span className="ml-auto text-white/60 text-xs font-mono">
                    {lahde.tyyppi === "luetuimmat" ? "🔥 LUETUIMMAT" : "📋 ETUSIVU"}
                  </span>
                </div>

                {lahde.uutiset.length === 0 ? (
                  <p className={`px-4 py-6 text-sm ${textMuted}`}>Ei tuloksia</p>
                ) : (
                  <ol className={`divide-y ${dividerColor}`}>
                    {lahde.uutiset.map((u, i) => {
                      const luettu = luetut.has(u.linkki);
                      const tallennettu = tallennetut.has(u.linkki);
                      return (
                        <li key={i} className={`group relative transition-colors ${hoverBg}`}>
                          <a
                            href={u.linkki}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => merkitseluetuksi(u.linkki)}
                            className="flex gap-3 px-4 py-3 items-start"
                          >
                            <span
                              className="text-sm font-black mt-0.5 min-w-[1.5rem] text-center"
                              style={{ color: lahde.vari, opacity: luettu ? 0.4 : 1 }}
                            >
                              {i + 1}
                            </span>
                            <div className="flex-1 min-w-0 pr-6">
                              <p className={`text-sm font-semibold leading-snug transition-colors ${luettu ? "text-gray-400 line-through decoration-1" : textPrimary} group-hover:opacity-80`}>
                                {u.otsikko}
                              </p>
                              {u.kuvaus && !haku && (
                                <p className={`text-xs mt-1 ${textMuted} line-clamp-2`}>{u.kuvaus}</p>
                              )}
                              <div className="flex items-center gap-2 mt-1">
                                {u.aika && (
                                  <span className={`text-xs font-mono ${textMuted}`}>{formatAika(u.aika)}</span>
                                )}
                                {u.kategoria && u.kategoria !== "muut" && (
                                  <span
                                    className={`text-xs px-1.5 py-0.5 rounded-full cursor-pointer ${
                                      valittuKategoria === u.kategoria
                                        ? "bg-indigo-600 text-white"
                                        : darkMode ? "bg-gray-800 text-gray-400" : "bg-gray-100 text-gray-500"
                                    }`}
                                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); setValittuKategoria(valittuKategoria === u.kategoria ? null : u.kategoria!); }}
                                  >
                                    {KATEGORIA_META[u.kategoria]?.emoji} {KATEGORIA_META[u.kategoria]?.nimi ?? u.kategoria}
                                  </span>
                                )}
                              </div>
                            </div>
                          </a>
                          {/* Tallenna-nappi */}
                          <button
                            onClick={(e) => toggleTallennettu(u.linkki, e)}
                            title={tallennettu ? "Poista tallennus" : "Tallenna artikkeli"}
                            className={`absolute right-3 top-3 text-base transition-all ${
                              tallennettu
                                ? "text-yellow-500"
                                : darkMode
                                ? "text-gray-700 hover:text-yellow-400 opacity-0 group-hover:opacity-100"
                                : "text-gray-200 hover:text-yellow-500 opacity-0 group-hover:opacity-100"
                            }`}
                          >
                            ★
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
