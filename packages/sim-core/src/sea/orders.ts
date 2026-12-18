import { z } from "zod";

/**
 * 海戦の戦隊の命令(docs/naval-design.md の2。CLAUDE.md のルール9の例外)。艦には陸の命令(経由点・姿勢・条件付き命令)を使わない。
 * squadron は戦隊の ID(シナリオの上級部隊の ID。切り離した艦・どの上級部隊にも属さない艦は艦の ID)。
 * 書かなかった項目は前の命令のまま(陸の命令と同じく、変えない限り次のターンも保つ)
 */
export const SeaSpeedSchema = z.enum(["stop", "slow", "cruise", "battle", "flank"]);
export type SeaSpeed = z.infer<typeof SeaSpeedSchema>;

export const SeaBandSchema = z.union([z.enum(["close", "hold", "open"]), z.object({ minM: z.number().min(0), maxM: z.number().positive() })]);
export type SeaBand = z.infer<typeof SeaBandSchema>;

const Vec2Schema = z.object({ x: z.number().finite(), y: z.number().finite() });

export const SeaReactionSchema = z.object({
  when: z.union([z.object({ type: z.literal("enemyShipSeen"), withinM: z.number().positive() }), z.object({ type: z.literal("shipDamaged"), below: z.number().gt(0).max(1) })]),
  then: z.enum(["engage", "withdraw", "torpedoAttack"]),
  band: SeaBandSchema.optional(),
});
export type SeaReaction = z.infer<typeof SeaReactionSchema>;

export const SeaOrderSchema = z.object({
  squadron: z.string().min(1).max(100),
  /** 針路(度)。toward・follow とどれか1つ。新しく決めたものが前のものに代わる */
  course: z.number().finite().optional(),
  /** その点へ向かう(着いたら、その時の針路のまま進む) */
  toward: Vec2Schema.optional(),
  /** 経由点:toward に着いたら、この点を順に回る(最後の点に着いたら、その時の針路のまま進む)。toward と一緒に書く */
  route: z.array(Vec2Schema).max(10).optional(),
  /** 別の戦隊(自陣営)の後ろにつく */
  follow: z.string().min(1).max(100).optional(),
  speed: SeaSpeedSchema.optional(),
  /** 針路を変えるときの回頭の仕方:逐次回頭(先頭の回頭点で順に曲がる)か一斉回頭(全艦が同時に曲がる) */
  turn: z.enum(["succession", "together"]).optional(),
  /** 陣形(ルールパックの naval.formations)。変えるのに時間がかかる */
  formation: z.string().min(1).max(50).optional(),
  /** 交戦:目標(敵の接触の ID)と距離の帯。null で交戦をやめる */
  engage: z.object({ target: z.string().min(1).max(100), band: SeaBandSchema }).nullable().optional(),
  /** 撃ち方:撃ち方始め・待て・帯に入ってから(交戦の距離の帯の内に入るまで撃たない。夜の奇襲)。待てと帯でも、撃ってきて位置の分かった艦には撃ち返す */
  fire: z.enum(["free", "hold", "band"]).optional(),
  /** 雷撃:自由・待て・撃ったら反転 */
  torpedoes: z.enum(["free", "hold", "turnAway", "close"]).optional(),
  /** 対艦誘導弾:自由(知っている敵の艦が届けば撃つ)・待て。CW6 */
  missiles: z.enum(["free", "hold"]).optional(),
  smoke: z.boolean().optional(),
  /** 潜水艦の深さ(浮上・潜望鏡深度・深深度。潜水艦の戦隊だけに効く。sea/submarine.ts) */
  depth: z.enum(["surface", "periscope", "deep"]).optional(),
  evade: z.boolean().optional(),
  /** 戦隊から艦を切り離す(切り離した艦は1隻の戦隊になり、その艦の ID で命令する) */
  detach: z.array(z.string().min(1).max(100)).max(30).optional(),
  /**
   * 反応(条件付きの命令。戦隊に1つ。ターンを止めずに敵に反応する。発動すると消える。null で取り消し):
   * when=敵の艦が withinM の内に見えた(enemyShipSeen)・戦隊の艦の浮力が below を下回った(shipDamaged)、
   * then=engage(いちばん近い見えている敵の艦と band の距離で交戦)・withdraw(敵から離れる針路へ全速)・torpedoAttack(詰めて雷撃して反転)
   */
  reaction: SeaReactionSchema.nullable().optional(),
  /** 切り離した艦を、この戦隊(もとの上級部隊)に戻す(近くにいれば列の後ろにつく) */
  rejoin: z.array(z.string().min(1).max(100)).max(30).optional(),
  /** 落伍した主力艦に、この戦隊の駆逐艦を1隻付けて退かせる(既定は付けない) */
  escortCripples: z.boolean().optional(),
  /** 自沈させる艦(この戦隊の艦で、動けないか大破したもの。naval.crew.scuttleBelow)。ターンの終わりに沈める。残っていた戦力は敵の戦果にしない */
  scuttle: z.array(z.string().min(1).max(100)).max(30).optional(),
  /**
   * 任務部隊の命令(squadron に任務部隊の ID を書いたときだけ。docs/naval-design.md の13):
   * disposition=配備の型(ルールパックの naval.taskForces.dispositions。null で配備を解き、隷下は今の針路のまま進む)、
   * guide=基準の戦隊(隷下の戦隊のどれか)、roles=戦隊ごとの役割、join=持ち場に戻す戦隊(個別に命令して外れた戦隊)。
   * 針路・向かう点・速力・回頭・陣形・交戦は基準の戦隊に、撃ち方・煙幕・回避運動は隷下の全戦隊に出す
   */
  disposition: z.string().min(1).max(50).nullable().optional(),
  guide: z.string().min(1).max(100).optional(),
  roles: z.record(z.string().min(1).max(100), z.string().min(1).max(50)).optional(),
  join: z.array(z.string().min(1).max(100)).max(30).optional(),
  /** 分離(任務部隊の命令):この戦隊を任務部隊から外す。2つ以上なら新しい任務部隊にまとめる。信号の遅れの後に効く */
  separate: z.array(z.string().min(1).max(100)).max(30).optional(),
  /**
   * 合同(任務部隊か戦隊の命令):この任務部隊(の全部の戦隊)か戦隊を、mergeInto の任務部隊に加える。
   * 信号の遅れの後、基準の戦隊どうしが naval.taskForces.mergeRadiusM の内にいれば加わり、離れていれば取りやめ
   */
  mergeInto: z.string().min(1).max(100).optional(),
});
export type SeaOrder = z.infer<typeof SeaOrderSchema>;
