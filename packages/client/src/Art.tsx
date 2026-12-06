import { useEffect, useState } from "react";

/**
 * 画面の飾りの史実の写真・絵(ユーザー判断 2026-11)。packages/client/public/art の manifest.json
 * (tools/assets/fetch_commons_art.py が Wikimedia Commons のパブリックドメイン・CC0 の画像から作る)。
 * 作戦・戦役・戦争の ID から画像を選び、なければ時代・種類で選ぶ。読めなければ何も出さない(飾りなので)
 */

export interface ArtImage {
  file: string;
  title: string;
  description: string;
  author: string;
  date: string;
  license: string;
  source: string;
}

export interface ArtManifest {
  images: Record<string, ArtImage>;
  scenarios: Record<string, string>;
  campaigns: Record<string, string>;
  wars: Record<string, string>;
}

let cache: Promise<ArtManifest | null> | null = null;

export function loadArt(): Promise<ArtManifest | null> {
  cache ??= fetch("/art/manifest.json")
    .then((r) => (r.ok ? (r.json() as Promise<ArtManifest>) : null))
    .catch(() => null);
  return cache;
}

export function useArt(): ArtManifest | null {
  const [art, setArt] = useState<ArtManifest | null>(null);
  useEffect(() => {
    let live = true;
    void loadArt().then((a) => live && setArt(a));
    return () => {
      live = false;
    };
  }, []);
  return art;
}

/** 年と種類から、決まった画像のない作戦・戦役に当てる画像のキー */
function fallbackKey(year: number | undefined, naval: boolean): string {
  if (year === undefined) return "title";
  if (year < 1500) return "loire";
  if (year < 1900) return "austerlitz";
  if (year < 1930) return "cantigny";
  if (naval) return "naval";
  if (year >= 1950) return "korea";
  return "ardennes";
}

/** 作戦(シナリオ)・戦役・戦争の画像。year は始まりの年(なければ表紙の画像) */
export function artFor(art: ArtManifest | null, ref: { scenario?: string; campaign?: string; war?: string; year?: number | undefined; naval?: boolean }): ArtImage | null {
  if (!art) return null;
  const key =
    (ref.scenario && art.scenarios[ref.scenario]) ||
    (ref.campaign && art.campaigns[ref.campaign]) ||
    (ref.war && art.wars[ref.war]) ||
    fallbackKey(ref.year, !!ref.naval);
  return art.images[key] ?? art.images.title ?? null;
}

/** 日付の文字列(1944-12-20 など)の年 */
export function yearOf(date: string | undefined): number | undefined {
  const m = date?.match(/^(\d{3,4})/);
  return m ? Number(m[1]) : undefined;
}

/** 画像の題を添え書きに:拡張子・下線・整理番号(NARA・NH・80-G・数字だけの括弧)を外し、長ければ切る */
export function cleanTitle(title: string): string {
  const t = title
    .replace(/\.(jpe?g|png)$/i, "")
    .replace(/_/g, " ")
    .replace(/\s*\((?:\d+|NH \d+|80-G-[\w-]+)\)\s*/g, " ")
    .replace(/\s*-\s*NARA\s*-\s*\d+.*$/, "")
    .replace(/^SC \d+[-\w]*\s*-\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
  return t.length > 70 ? `${t.slice(0, 68)}…` : t;
}

/**
 * 書類に貼った写真:セピアに焼いて少し傾け、四隅に写真の留め、下に手書き風の添え書きと出典。
 * tilt はかたむき(度)。caption を省くと画像の題
 */
export function Photo({ img, caption, tilt = -1.5, className = "", testId }: { img: ArtImage | null; caption?: string; tilt?: number; className?: string; testId?: string }) {
  if (!img) return null;
  return (
    <figure className={`photo ${className}`} style={{ transform: `rotate(${tilt}deg)` }} data-testid={testId}>
      <div className="photo-frame">
        <img src={`/art/${img.file}`} alt={img.description || img.title} loading="lazy" />
        <span className="corner tl" />
        <span className="corner tr" />
        <span className="corner bl" />
        <span className="corner br" />
      </div>
      <figcaption>
        {caption ?? cleanTitle(img.title)}
        <span className="credit" title={`${img.title} / ${img.author} / ${img.license}`}>
          {img.license}
        </span>
      </figcaption>
    </figure>
  );
}

/** 写真と音の出典の一覧(表紙の「写真と音の出典」) */
export function ArtCredits() {
  const art = useArt();
  if (!art) return <p className="muted">写真を読み込めませんでした。</p>;
  return (
    <section className="art-credits" data-testid="art-credits">
      <p className="muted">
        画面の写真・絵は Wikimedia Commons のパブリックドメイン(米国政府の著作物・著作権の切れた古い写真と絵画など)と CC0 のものだけを使っています。題・作者・許諾は各画像の出典のページのとおりです。
      </p>
      <ul>
        {Object.entries(art.images).map(([key, img]) => (
          <li key={key}>
            <img src={`/art/${img.file}`} alt="" loading="lazy" />
            <div>
              <b title={img.title}>{cleanTitle(img.title)}</b>
              <div className="muted">
                {[img.author, img.date, img.license].filter(Boolean).join("・")}
              </div>
              {img.description && <div className="muted desc">{img.description}</div>}
              <a href={img.source} target="_blank" rel="noreferrer">
                出典のページ
              </a>
            </div>
          </li>
        ))}
      </ul>
      <SoundCredits />
    </section>
  );
}

interface SoundCredit {
  title: string;
  author: string;
  license: string;
  source: string;
}

/** 効果音の出典(public/audio/sfx/manifest.json の credits。tools/assets/fetch_sfx.py が書く) */
function SoundCredits() {
  const [credits, setCredits] = useState<SoundCredit[] | null>(null);
  useEffect(() => {
    let live = true;
    fetch("/audio/sfx/manifest.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((m: { credits?: SoundCredit[] } | null) => live && setCredits(m?.credits ?? []))
      .catch(() => live && setCredits([]));
    return () => {
      live = false;
    };
  }, []);
  if (!credits?.length) return null;
  return (
    <div className="sound-credits" data-testid="sound-credits">
      <h2>効果音</h2>
      <p className="muted">
        戦場の効果音は OpenGameArt と Wikimedia Commons の CC0・パブリックドメインの録音から切り出し、大きさをそろえたものです。飛行機・対空砲火と画面の音はブラウザの中で合成しています。
      </p>
      <ul>
        {credits.map((c) => (
          <li key={c.source + c.title}>
            <b>{c.title}</b>
            <span className="muted">
              {" "}
              {c.author}・{c.license}
            </span>{" "}
            <a href={c.source} target="_blank" rel="noreferrer">
              出典のページ
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * 戦闘中の横の欄の上に貼る、作戦の写真(小さく。畳める。畳んだかはブラウザに覚える)
 */
export function OperationPhoto({ scenarioId, startDate, naval }: { scenarioId: string; startDate?: string | undefined; naval: boolean }) {
  const art = useArt();
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem("brigade.opPhoto") !== "closed";
    } catch {
      return true;
    }
  });
  const img = artFor(art, { scenario: scenarioId, year: yearOf(startDate), naval });
  if (!img) return null;
  return (
    <details
      className="op-photo"
      open={open}
      onToggle={(e) => {
        const o = (e.currentTarget as HTMLDetailsElement).open;
        setOpen(o);
        try {
          localStorage.setItem("brigade.opPhoto", o ? "open" : "closed");
        } catch {}
      }}
      data-testid="op-photo"
    >
      <summary>作戦の写真</summary>
      <Photo img={img} tilt={-1.2} className="side-photo" />
    </details>
  );
}
