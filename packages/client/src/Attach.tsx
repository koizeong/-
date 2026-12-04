import type { DevelopmentInfo } from "@brigade/protocol";
import { canAttachFrom, type Toe } from "@brigade/sim-core";

export type AttachmentDraft = { from: string; element: number; to: string };

/**
 * 部隊の階層と配属(戦いの前):上級部隊の木に陣営の部隊を並べ、機甲・戦車駆逐の部隊の中隊を、歩兵の部隊に付ける(中隊単位)。
 * 付けた中隊は、その部隊の編制表の要素になって一緒に動き撃ち合う(歩兵連隊に突撃砲中隊を付けて火力を底上げするなど)。
 * 戦いの途中で付け替えることはない。正しいかの最終的な検証はサーバーが行う
 */
export function AttachPanel({
  info,
  side,
  toeOf: toeOfIn,
  attachments,
  onChange,
  engineerOnly = false,
}: {
  info: DevelopmentInfo;
  side: string;
  /** 部隊のいまの編制表(差し替えの後) */
  toeOf: (unitId: string) => Toe | undefined;
  attachments: AttachmentDraft[];
  onChange: (next: AttachmentDraft[]) => void;
  /** 工兵の中隊の配属だけ(装備編成のない作戦) */
  engineerOnly?: boolean;
}) {
  const rule = engineerOnly ? undefined : info.development.attachment;
  const eng = info.engineer;
  // 装備編成で差し替えてよい部隊と、工兵の配属ならその陣営の初めからいる部隊すべて
  const base = engineerOnly ? [] : (info.sides[side]?.units ?? []).filter((u) => u.reinforcementTurn === undefined);
  const units = [...base, ...(eng?.units[side] ?? []).filter((u) => !base.some((b) => b.id === u.id))];
  if ((!rule && !eng) || units.length === 0) return null;
  const toeOf = (id: string) => toeOfIn(id) ?? info.toes.toes[units.find((u) => u.id === id)?.toe ?? ""];
  const inBase = (id: string) => base.some((u) => u.id === id);
  const branchOf = (id: string) => toeOf(id)?.branch ?? "";
  const isEngineer = (id: string) => !!eng && branchOf(id) === "engineer";
  /** 部隊 from の中隊を付けられる部隊 */
  const hostsFor = (from: string) =>
    isEngineer(from) ? units.filter((u) => u.id !== from && eng!.toBranches.includes(branchOf(u.id))) : rule && inBase(from) ? units.filter((u) => inBase(u.id) && u.id !== from && rule.toBranches.includes(branchOf(u.id))) : [];
  const sources = units.filter((u) => {
    const t = toeOf(u.id);
    return !!t && (isEngineer(u.id) || (!!rule && inBase(u.id) && canAttachFrom(t, rule))) && hostsFor(u.id).length > 0;
  });
  if (sources.length === 0) return null;
  const used = (from: string, element: number) => attachments.filter((a) => a.from === from && a.element === element).length;
  const perHost = (to: string, engineer: boolean) => attachments.filter((a) => a.to === to && isEngineer(a.from) === engineer).length;
  const maxFor = (from: string) => (isEngineer(from) ? eng!.maxPerHost : (rule?.maxPerHost ?? 0));
  const name = (id: string) => `${id}(${toeOf(id)?.name ?? "?"})`;

  // 上級部隊の木(陣営の分)。どの上級部隊にも入っていない部隊は「直轄・その他」
  const fs = Object.entries(info.formations).filter(([, f]) => f.side === side);
  const listed = new Set(fs.flatMap(([, f]) => f.units));
  const children = (parent: string | undefined) => fs.filter(([, f]) => f.parent === parent);
  const unitRow = (id: string) => {
    const t = toeOf(id);
    if (!t || !units.some((u) => u.id === id)) return null;
    const isSource = sources.some((u) => u.id === id);
    const mine = attachments.map((a, i) => ({ a, i })).filter(({ a }) => a.to === id);
    return (
      <li key={id}>
        <b>{name(id)}</b>
        {isSource && (
          <ul>
            {t.elements.map((e, ei) => {
              const left = e.count - used(id, ei);
              return (
                <li key={ei}>
                  {e.name} 残り {left}/{e.count}
                  {left > 0 && (
                    <select
                      value=""
                      data-testid={`attach-${id}-${ei}`}
                      onChange={(ev) => ev.target.value && onChange([...attachments, { from: id, element: ei, to: ev.target.value }])}
                    >
                      <option value="">1個中隊を配属…</option>
                      {hostsFor(id)
                        .filter((h) => perHost(h.id, isEngineer(id)) < maxFor(id))
                        .map((h) => (
                          <option key={h.id} value={h.id}>
                            {name(h.id)}へ
                          </option>
                        ))}
                    </select>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {mine.length > 0 && (
          <ul className="attached">
            {mine.map(({ a, i }) => (
              <li key={i}>
                配属:{toeOf(a.from)?.elements[a.element]?.name ?? "?"}({a.from}から)
                <button className="x" onClick={() => onChange(attachments.filter((_, k) => k !== i))}>
                  外す
                </button>
              </li>
            ))}
          </ul>
        )}
      </li>
    );
  };
  const tree = (parent: string | undefined) =>
    children(parent).map(([fid, f]) => (
      <li key={fid}>
        <span className="formation">{f.name}</span>
        <ul>
          {f.units.map(unitRow)}
          {tree(fid)}
        </ul>
      </li>
    ));
  const others = units.filter((u) => !listed.has(u.id));
  return (
    <section className="attach" data-testid="attach-panel">
      <h4>{engineerOnly ? "工兵の配属" : "部隊の階層と配属"}</h4>
      {rule && (
        <p className="muted">
          機甲・戦車駆逐の部隊の中隊を、歩兵の部隊に付けられます(1部隊に{rule.maxPerHost}個中隊まで。戦いの途中では付け替えません)。付けた中隊は歩兵の足で一緒に動き、歩兵が近くで護衛します。
        </p>
      )}
      {eng && sources.some((u) => isEngineer(u.id)) && (
        <p className="muted">
          工兵大隊は、大隊のまま使うか、中隊に分けて歩兵・機甲などの部隊に配属できます(1部隊に工兵{eng.maxPerHost}個中隊まで)。配属した工兵中隊のある部隊は、架橋・対戦車壕を含むすべての工兵の作業ができます。歩兵連隊の常設の工兵小隊は、地雷原・鉄条網・啓開・橋の爆破だけで、作業も遅くなります。
        </p>
      )}
      <ul className="tree">
        {tree(undefined)}
        {others.length > 0 && (
          <li>
            <span className="formation">直轄・その他</span>
            <ul>{others.map((u) => unitRow(u.id))}</ul>
          </li>
        )}
      </ul>
    </section>
  );
}
