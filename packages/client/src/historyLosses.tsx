/**
 * 戦闘詳報の「史実の損害との比べ」(ユーザー判断 2026-12)。史実の結果が一方的だった戦いは、勝ち負けだけでは腕前が分からないので、
 * この戦闘の損耗(失った戦力の割合)を、シナリオの historicalOutcome.losses(史実で失った割合)と陣営ごとに並べて評価する
 */

export interface LossGrade {
  /** −2(ずっと重い)〜 +2(ずっと軽い)。損害は軽いほどよい */
  score: number;
  text: string;
}

/** この戦闘の損耗 game を、史実の損耗 hist と比べる(小さな差を大きく見せないよう、両方に1ポイント足して割る) */
export function lossGrade(game: number, hist: number): LossGrade {
  const r = (game + 0.01) / (hist + 0.01);
  if (r <= 0.6) return { score: 2, text: "史実よりずっと軽い" };
  if (r <= 0.85) return { score: 1, text: "史実より軽い" };
  if (r <= 1.2) return { score: 0, text: "ほぼ史実どおり" };
  if (r <= 1.6) return { score: -1, text: "史実より重い" };
  return { score: -2, text: "史実よりずっと重い" };
}

/** 交換比(敵の損耗 ÷ 自軍の損耗)。自軍の損耗が0に近いときに跳ね上がらないよう 1ポイント足す */
export function exchangeRatio(own: number, enemy: number): number {
  return (enemy + 0.01) / (own + 0.01);
}

/**
 * 総評:結果の段階(自陣営から見た −2〜2)と、損害の交換比を史実と比べて一言にする。
 * 交換比が史実の 1.25 倍より良ければ「安く」、0.8 倍より悪ければ「高くついた」
 */
export function lossVerdict(o: { myRank: number; histRank: number; own: number; enemy: number; histOwn: number; histEnemy: number }): string {
  const k = exchangeRatio(o.own, o.enemy) / exchangeRatio(o.histOwn, o.histEnemy);
  const cost = k >= 1.25 ? "cheap" : k <= 0.8 ? "dear" : "same";
  if (o.myRank > o.histRank) return cost === "dear" ? "史実より良い結果だが、損害の釣り合いは史実より悪い" : cost === "cheap" ? "史実より良い結果を、史実より安い代価で収めた" : "史実より良い結果を、史実なみの代価で収めた";
  if (o.myRank < o.histRank) return cost === "cheap" ? "結果は史実に及ばないが、損害の釣り合いは史実より良い" : cost === "dear" ? "結果も損害の釣り合いも史実に及ばない" : "結果は史実に及ばず、損害の釣り合いは史実なみ";
  return cost === "cheap" ? "史実どおりの結果を、史実より安い代価で収めた" : cost === "dear" ? "史実どおりの結果だが、代価は史実より高くついた" : "結果も損害の釣り合いも、ほぼ史実どおり";
}

const pct = (v: number) => `${(v * 100).toFixed(v < 0.1 ? 1 : 0)}%`;

export function HistoryLosses({
  sides,
  me,
  losses,
  game,
  note,
  myRank,
  histRank,
  lopsided,
}: {
  sides: { id: string; name: string; color: string }[];
  me: string;
  losses: Record<string, { share: number; text: string }>;
  game: Record<string, number | undefined>;
  note?: string | undefined;
  myRank: number;
  histRank: number;
  lopsided: boolean;
}) {
  const rows = sides.filter((s) => losses[s.id] && game[s.id] !== undefined);
  if (rows.length === 0) return null;
  const enemy = sides.find((s) => s.id !== me);
  const both = enemy && losses[me] && losses[enemy.id] && game[me] !== undefined && game[enemy.id] !== undefined;
  const max = Math.max(0.05, ...rows.flatMap((s) => [losses[s.id]!.share, game[s.id]!]));
  return (
    <div className="history-losses" data-testid="history-losses">
      <h4>史実の損害との比べ</h4>
      {lopsided && <p className="muted">史実では一方的な戦いでした。勝ち負けに加えて、どれだけの代価で戦ったかで腕前を測ります。</p>}
      <table className="ledger">
        <thead>
          <tr>
            <th>陣営</th>
            <th>この戦闘</th>
            <th>史実</th>
            <th>比べ</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => {
            const h = losses[s.id]!;
            const g = game[s.id]!;
            // 自陣営は損害が軽いほどよい、敵は重いほどよい(敵に与えた損害)
            const grade = lossGrade(g, h.share);
            const good = s.id === me ? grade.score : -grade.score;
            return (
              <tr key={s.id}>
                <td>
                  <span style={{ color: s.color }}>■</span> {s.name}
                  {s.id === me ? "(自軍)" : ""}
                </td>
                <td className="num">
                  {pct(g)}
                  <span className="loss-bar" style={{ width: `${(g / max) * 60}px`, background: s.color }} />
                </td>
                <td className="num" title={h.text}>
                  {pct(h.share)}
                  <span className="loss-bar hist" style={{ width: `${(h.share / max) * 60}px`, borderColor: s.color }} />
                  <div className="muted small">{h.text}</div>
                </td>
                <td className={good > 0 ? "better" : good < 0 ? "worse" : ""}>{s.id === me ? grade.text : `敵の損害は${grade.text}`}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {both && (
        <p className="versus-losses" data-testid="loss-verdict">
          損害の交換比(敵の損耗 ÷ 自軍の損耗):この戦闘 {exchangeRatio(game[me]!, game[enemy!.id]!).toFixed(2)}、史実 {exchangeRatio(losses[me]!.share, losses[enemy!.id]!.share).toFixed(2)}。
          <b>{lossVerdict({ myRank, histRank, own: game[me]!, enemy: game[enemy!.id]!, histOwn: losses[me]!.share, histEnemy: losses[enemy!.id]!.share })}</b>
        </p>
      )}
      {note && <p className="muted small">{note}</p>}
    </div>
  );
}
