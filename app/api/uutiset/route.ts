import { NextResponse } from "next/server";
import { XMLParser } from "fast-xml-parser";
import { tallenna, type LahdeData } from "@/lib/store";

const LAHDET = [
  {
    id: "yle",
    nimi: "Yle",
    vari: "#00519A",
    logo: "https://yle.fi/favicon.ico",
    tyyppi: "luetuimmat",
    rss: "https://feeds.yle.fi/uutiset/v1/mostRead/YLE_UUTISET.rss",
  },
  {
    id: "hs",
    nimi: "Helsingin Sanomat",
    vari: "#C8001E",
    logo: "https://www.hs.fi/favicon.ico",
    tyyppi: "etusivu",
    rss: "https://www.hs.fi/rss/tuoreimmat.xml",
  },
  {
    id: "is",
    nimi: "Ilta-Sanomat",
    vari: "#E8000D",
    logo: "https://www.is.fi/favicon.ico",
    tyyppi: "etusivu",
    rss: "https://www.is.fi/rss/uutiset.xml",
  },
  {
    id: "il",
    nimi: "Iltalehti",
    vari: "#E8600A",
    logo: "https://www.iltalehti.fi/favicon.ico",
    tyyppi: "etusivu",
    rss: "https://www.iltalehti.fi/rss/uutiset.xml",
  },
  {
    id: "kauppalehti",
    nimi: "Kauppalehti",
    vari: "#FF6600",
    logo: "https://www.kauppalehti.fi/favicon.ico",
    tyyppi: "etusivu",
    rss: "https://feeds.kauppalehti.fi/rss/main",
  },
];

const parser = new XMLParser({ ignoreAttributes: false });

const KATEGORIAT: Record<string, string[]> = {
  kotimaa: ["kotimaa", "suomi", "helsinki", "tampere", "turku", "oulu", "espoo", "vantaa", "eduskunta", "hallitus", "ministeri", "kunta", "kaupunki"],
  ulkomaat: ["ulkomaat", "venäjä", "ukraina", "yhdysvallat", "usa", "trump", "eu", "eurooppa", "kiina", "ruotsi", "nato", "israel", "iran", "saksa", "ranska"],
  politiikka: ["politiikka", "poliitikko", "puolue", "vaalit", "eduskunta", "hallitus", "ministeri", "pääministeri", "presidentti", "orpo", "purra"],
  talous: ["talous", "pörssi", "osake", "euro", "inflaatio", "korko", "yritys", "konkurssi", "yt-neuvottelu", "lomautus", "irtisanominen", "investointi", "kauppa", "sijoittaminen"],
  urheilu: ["urheilu", "jalkapallo", "jääkiekko", "hiihto", "yleisurheilu", "tennis", "mm-kisat", "olympia", "liiga", "nhl", "f1", "formula", "sm-liiga", "maajoukkue"],
  turvallisuus: ["puolustus", "armeija", "sotilas", "poliisi", "rikos", "rikosepäily", "sota", "hyökkäys", "droonit", "ase", "turvallisuus", "terrorismi"],
  teknologia: ["teknologia", "tekoäly", "ai", "some", "tietokone", "sovellus", "startup", "nokia", "google", "apple", "meta", "microsoft", "some"],
  terveys: ["terveys", "sairaala", "lääke", "koronavirus", "pandemia", "hyvinvointi", "mielenterveys", "tutkimus", "rokote"],
};

function luokittele(otsikko: string, kuvaus: string, rssKategoria: string): string {
  const teksti = `${otsikko} ${kuvaus} ${rssKategoria}`.toLowerCase();
  for (const [kategoria, sanat] of Object.entries(KATEGORIAT)) {
    if (sanat.some((s) => teksti.includes(s))) return kategoria;
  }
  return "muut";
}

async function haeUutiset(lahde: (typeof LAHDET)[0]) {
  try {
    const res = await fetch(lahde.rss, {
      next: { revalidate: 900 },
      headers: { "User-Agent": "Mozilla/5.0 (compatible; UutisKooste/1.0)" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const xml = await res.text();
    const data = parser.parse(xml);
    const items = data?.rss?.channel?.item ?? [];
    const lista = Array.isArray(items) ? items : [items];
    return lista.slice(0, 5).map((item: Record<string, unknown>) => {
      const otsikko = String(item.title ?? "");
      const kuvaus = String(item.description ?? "").replace(/<[^>]*>/g, "").slice(0, 120);
      const rssKat = Array.isArray(item.category)
        ? item.category.join(" ")
        : String(item.category ?? "");
      return {
        otsikko,
        linkki: String(item.link ?? ""),
        aika: String(item.pubDate ?? ""),
        kuvaus: kuvaus || undefined,
        kategoria: luokittele(otsikko, kuvaus, rssKat),
      };
    });
  } catch {
    return [];
  }
}

export async function GET() {
  const tulokset: LahdeData[] = await Promise.all(
    LAHDET.map(async (lahde) => ({
      id: lahde.id,
      nimi: lahde.nimi,
      vari: lahde.vari,
      logo: lahde.logo,
      tyyppi: lahde.tyyppi,
      uutiset: await haeUutiset(lahde),
    }))
  );
  tallenna(tulokset);
  return NextResponse.json(tulokset);
}
