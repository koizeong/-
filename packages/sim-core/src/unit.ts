import type { Hull } from "./sea/damage.js";
import type { AirOrder } from "./air-groups.js";
import type { AswState, SubState } from "./sea/submarine.js";
import type { Vec2 } from "./geometry.js";
import type { ConditionalOrder } from "./orders.js";
import type { RoutePoint } from "./pathfinding.js";

/** 縦隊 / 展開中 / 展開済み。攻撃できるのは展開済みだけ。 */
export type Formation = "column" | "deploying" | "deployed";

/** 行軍(速いが縦隊) / 戦闘移動(展開したまま、速度は行軍の約半分) */
export type MoveMode = "march" | "combat";

export interface Unit {
  readonly id: string;
  readonly side: string;
  /** 兵科ID(兵科パックのキー)。編制表の branch と一致させる */
  readonly branch: string;
  /** 編制表ID(編制パックのキー)。航空隊は兵装を積み替えると兵装の編制表「ID@兵装」に替わる(loadouts.ts) */
  toe: string;
  /** 空襲の足止めの残り(秒)。この間は移動の速さがルールパックの airOps.effects.pin.speedMultiplier 倍 */
  airPinnedSec?: number;
  /** 上陸してからの残りの秒(上陸から1ターン。特技の landingDeployMultiplier が効く間) */
  landingSec?: number;
  /** 障害物(地雷原・鉄条網・対戦車壕)で止まっている残り(秒)。この間は動けない(engineering.ts) */
  obstacleHaltSec?: number;
  /** 伏撃を受けた混乱の残り(秒)。この間は火力が combat.ambush.firepowerMultiplier 倍 */
  ambushedSec?: number;
  /** 伏撃を受けて殺傷地帯で止まっている残り(秒)。この間は動けない */
  ambushHaltSec?: number;
  /** 伏撃が強襲で崩された残りの秒(combat.ambush.broken。伏撃の側) */
  ambushBrokenSec?: number;
  /**
   * 伏撃班(ユーザー判断 2026-12、docs/research/ambush.md の7):親の部隊 of から戦力の一部を分けて、隠れられる地形の地点 at に出した見えない分遣。
   * 命令は受けず、着くと伏撃の姿勢で待ち、撃ち始めて(撃たれて)combat.ambush.team.returnAfterMinutes 経つか、親が離れる・潰走すると親に戻る。
   * firedSec は撃ち合いを始めた時刻(秒)、merged は親に戻った(このターンの終わりに盤から除く。損耗ではない)
   */
  ambushTeam?: { of: string; at: Vec2; firedSec?: number; merged?: boolean; /** 回収を命じられた(伏撃をやめて親へ歩いて戻る) */ recalled?: boolean };
  /** 砲を前車につなぐ(撤収)残りの秒。この間は動かず撃てない(兵科の packUpMinutes) */
  limberSec?: number;
  /** 密集(combat.crowding):味方と重なり合っている時間の蓄え(秒)と、いまのかぶる割合(crowding.ts) */
  crowding?: { sec: number; overlap: number };
  /**
   * 高射砲の構え(ルールパックの antiAir.groundFire。antiair.ts の updateAntiAirRoles):air = 防空が主(地上への火力が落ちる)、
   * ground = 近くの敵の陸の部隊を撃つ(対空が落ちる)、free = 相手に飛べる航空戦力がない(どちらも満)。省略は前の決まり
   */
  aaRole?: "air" | "ground" | "free";
  /** 工兵資材の残り(0〜1。省略は満タン)。上限は工兵の人員 × ルールパックの engineering.storesPerEngineerT */
  engineerStores?: number;

  pos: Vec2;
  /** 正面の方位(度、北0・時計回り) */
  facing: number;
  formation: Formation;
  /** 展開中に経過した時間(秒)。1ターン分たまると展開済みになる */
  deployProgressSec: number;
  entrenchment: number;
  /** 姿勢ID(ルールパックの stances のキー) */
  stance: string;
  /** 切替中の姿勢。切替中のターンは defaultStance として扱う */
  pendingStance: string | null;
  /** 今の姿勢になってから(切替が終わってから)過ぎたターン数。効果の続くターン数の判定に使う */
  stanceTurns: number;
  /**
   * 分単位で替わる姿勢(ルールパックの姿勢の changeMinutes。ナポレオン戦争の隊形)の、切替が終わるまでの残り秒。
   * 0 以下になったステップで切り替わる(ターンの終わりを待たない)。ターンの終わりに残っていれば次のターンへ持ち越す
   */
  stanceChangeSec?: number;
  /** 続けて砲撃を受けたターン数(前のターンまで。combat.repeatedBombardment。1以上なら砲撃の戦力への損害が下がる)。受けなかったターンで消える */
  shelledTurns?: number;
  /** このターンにすぐ出た姿勢(予備 releaseImmediate)。このターンの反撃の好機には、出た姿勢の倍率も使う。ターンの終わりに消す */
  releasedFrom?: string;
  /** 黒色火薬の硝煙(0〜1。ルールパックの combat.smoke)。撃つとたまり、時間で晴れる。撃つ側・撃たれる側の煙は当たりと見通しを下げる */
  smoke?: number;
  /** 隊形の乱れ(0〜1。ルールパックの cohesion)。地形を越える・正面の変換・突撃・損害で増え、止まっていれば戻る。火力と突撃への落ち着きを下げる */
  disorder?: number;
  /** 斉射の武器で最後に撃った時刻(秒。ルールパックの combat.volley)。撃たずに restoreMinutes 過ぎれば、また装填して待った最初の斉射になる */
  volleyFiredAt?: number;
  /** 今の撃ち合いを撃ち始めた時刻(秒。斉射の武器。撃ち続けた分だけ銃身が汚れ効きが落ちる combat.volley.foulingPerMin) */
  firingSinceSec?: number;
  /** 続けて包囲されているターン数(包囲が解ければ0)。包囲されている間は士気が回復しない */
  encircledTurns: number;
  /**
   * 包囲の様子(画面用。ターンの終わりに決める)。cause=このターンに包囲と数えた理由
   * (ring=全方向がふさがれた・trapped=潰走して逃げ道をふさがれた・isolated=補給路から切れ弾も尽き、近くに敵)。
   * rays=逃げ道の各方向(近くに敵の陸の部隊がいて、どこか1方向でもふさがれているときだけ)
   */
  encircle?: { cause?: "ring" | "trapped" | "isolated"; rays?: { bearing: number; blockedAtM: number | null; by?: "enemy" | "terrain" }[] };
  /** 潰走した回数(潰走を重ねた部隊は、立ち直れる士気の上限が下がる。morale.routCeilingLoss) */
  routs?: number;
  /** 練度(ルールパックの training.levels のキー)。省略はルールパックの既定 */
  training?: string;
  /** 展開済みで動かずにいた累計時間(秒)。陣地の段はこの時間で決まる(動くと0) */
  dugInSeconds: number;

  /** 損害の3ゲージ(0〜1)。戦力・士気は1が満タン、制圧は0が無傷 */
  strength: number;
  suppression: number;
  morale: number;

  /** 疲労(0〜1、0が元気)。損害の3ゲージとは別の状態 */
  fatigue: number;

  /** 携行備蓄。編制表の上限に対する割合(0〜1) */
  ammo: number;
  fuel: number;
  /**
   * 砲弾(間接射撃の弾。0〜1)。ルールパックに supply.shells があるときだけ使い、直接射撃の弾薬 ammo とは別に減り、別に補給される。
   * 間接射撃の武器のない部隊は1のまま。艦の主砲の弾(shells)とは別
   */
  indirectAmmo: number;
  /** 直近のターン終了時に、補給路で味方の集積所とつながっていたか */
  supplied: boolean;
  /** 潰走中(命令を受け付けず、撃たない) */
  routed: boolean;
  /** 撃って位置が露呈している(伏撃の見つかりにくさが効かない)。撃たずに1ターン過ごすと戻る */
  revealed: boolean;
  /** 前のターンに動いた(後手からの一撃の判定に使う) */
  movedLastTurn: boolean;
  /** 前のターンに撃たれた(直接射撃・砲撃・空襲のどれでも。損害を受けたとき)。対砲兵戦の決まりで、砲撃の要請を止める */
  underFire?: boolean;

  // --- 命令(変更しない限り次ターンも保持する) ---
  /** 残りの経路(経由点の間は道路・地形から自動生成)。空なら停止 */
  route: RoutePoint[];
  moveMode: MoveMode;
  /** 到着後の正面方向。null なら進行方向のまま */
  facingOnArrival: number | null;
  /** 停止したら展開を始める。展開を始めた時点で消費する */
  deployAfterStop: boolean;
  /** 条件付き命令(1つまで)。発動すると消える */
  conditional: ConditionalOrder | null;
  /** 追撃している敵(この陣営から見た contactId)。目的地として扱い、解決のたびに経路を引き直す。なければ追撃していない */
  pursuing?: string;
  /**
   * 残っている耐久のうち、装甲の部分の割合(装甲と非装甲を分けて持つ編制表だけ。省略は満員のときの割合)。
   * 機関銃で随伴歩兵が削られると上がり、対戦車の武器で戦車が削られると下がる
   */
  armoredShare?: number;

  /** この部隊自身が接触している敵部隊のID(新たな接触の判定用。クライアントには出さない) */
  inContactWith: string[];

  /** 艦艇の戦隊の陣形(ルールパックの naval.formations のキー)。省略はルールパックの既定 */
  navalFormation?: string;
  /** 変えている途中の陣形と、変え終わるまでの残り時間(秒)。変えている間は前の陣形のまま */
  navalChange?: { to: string; leftSec: number };
  /** 魚雷を撃った時間の合計(秒)。naval.torpedoSalvoMinutes に達すると撃ち尽くし */
  torpedoSecUsed?: number;
  /** 航空隊の様子(編制表の air を持つ部隊) */
  air?: AirState;
  /** 地上の地対空誘導弾の陣地の撃った数と、次に撃てる時刻(BVR3。空対空の誘導弾と同じ仕組みで撃つ air-missiles.ts) */
  /** suppressedUntil:SEAD に撃たれて電探を止めている刻限(AIR3) */
  sam?: { aamFired?: Record<string, number>; aamReadyAt?: number; suppressedUntil?: number };
  /** 1隻ずつの艦の損傷(火災・浸水・失った砲の割合。0〜1)。砲戦(naval.gunnery)で起きる */
  shipDamage?: { fire: number; flooding: number; gunsLost: number; powerOut?: number };
  /** 艦の状態(当たった場所ごとの損害。docs/naval-design.md の6) */
  hull?: Hull;
  /** 艦の射撃の解(砲の武器ごとの目標と解。docs/naval-design.md の5) */
  fc?: Record<string, { target: string; solution: number }>;
  /** 空母の飛行甲板がふさがっている残り(秒。発艦・着艦の順番待ち) */
  deckBusySec?: number;
  /** 戦隊を離れている艦(落伍したか、命令で切り離した)。旗艦について行かず、自分への命令で動く */
  detached?: boolean;
  /** 走る魚雷の残りの斉射の数と、次に撃てる時刻(秒)。省略は撃っていない(1 + 次発装填の数が残っている) */
  torpedoLoad?: { salvosLeft: number; readyAt: number };
  /** 対艦誘導弾の残り(武器ごとの発数)と、次に撃てる時刻(秒)。省略は撃っていない(発射機の数 ×(1 + 予備)が残っている。CW6) */
  missileLoad?: { left: Record<string, number>; readyAt: number };
  /** 艦の射撃の修正:撃ち続けている目標と、撃ち続けた時間(分) */
  ranging?: { targetId: string; minutes: number };
  /** 艦の、前の刻みに出していた速さ(m/秒)。航跡の見つかりやすさに使う(naval.sighting.wake) */
  speedMps?: number;
  /** 艦が電探で追っている敵の艦と、追った時間(分)。見分けるまで撃たない(naval.identification) */
  identifying?: Record<string, number>;
  /** 艦の主砲・副砲の残りの弾(武器ごとの徹甲弾・榴弾の数)。編制表の batteries の apPerGun・hePerGun から始め、砲戦で減る */
  shells?: Record<string, { ap: number; he: number }>;
  /** 電話線の先(ルールパックの comms。無線のない部隊の観測射撃の遅れ。省略はまだ線を引いていない=今の位置) */
  wireEnd?: Vec2;
  /** 揚弾している弾が榴弾(対地砲撃のため)。艦を撃ち始めると、naval.gunnery.ammo.switchMinutes の間撃ってから徹甲弾に替わる。数は替えた残りの分(分) */
  heLoaded?: number;
  /** 艦が探照灯で照らされている(この刻みだけ) */
  illuminated?: boolean;
  /** 艦の哨戒:経路を使い切ったら、次の哨戒点へ向かう(繰り返し)。命令を受けるとやめる。next は次に向かう点の番号 */
  patrol?: { points: Vec2[]; next: number };
  /** 戦闘配置についていない艦(naval.battleStations)。alarmed は敵を見つけて配置につきはじめた、minutes は残りの時間(分) */
  unready?: { alarmed: boolean; minutes: number };
  /** 雷跡を見て避けている(避けている斉射、いつまで、終わったら戻す命令) */
  /** 大破して戦列を離れた(1隻に1度だけ。naval.crew.breakOffBelow) */
  brokeOff?: boolean;
  /** 艦が初めて撃たれた時刻(秒。暗いときの戦列離脱の判断の遅れに使う) */
  firstHitSec?: number;
  /** 雷撃して反転を命じられている(撃ったら敵から離れる。OrderBody.torpedoTurnAway) */
  torpedoTurnAway?: boolean;
  combing?: { salvoId: string; untilSec: number; heading: number };
  /** 潜水艦の深さ・電池・知られている陣営(sea/submarine.ts。編制表の ship.type が submarine の艦) */
  sub?: SubState;
  /** 艦の速さの上限(m/秒。曳航中など。シナリオの maxSpeedKnots) */
  maxSpeedMps?: number;
  /** 対潜の艦の残りの爆雷の攻撃と、次に攻撃できる時刻(初めて攻撃するときに付く) */
  asw?: AswState;
}

/** 航空隊の様子。母艦(艦艇の戦隊)か陸の飛行場を基地にする */
export interface AirState {
  /** 母艦の ID。省略は陸の飛行場 basePos */
  baseId?: string;
  basePos?: Vec2;
  /** 地図の外の陸の飛行場(名前・地図の真ん中から見た方位と距離)。basePos はそこを指す */
  airfield?: { name: string; bearingDeg: number; distanceM: number };
  /** ready=発進できる / spotting=甲板に並べて発艦を待つ / outbound=目標へ / attacking=攻撃中 / returning=帰投中 / rearming=積み直し中 / cap=上空直衛 / searching=索敵 */
  status: "ready" | "spotting" | "outbound" | "attacking" | "returning" | "rearming" | "cap" | "searching";
  /** 発艦を待っている命令と、発艦までの残り(秒) */
  pending?: { kind: "strike"; targetId: string; point: Vec2 } | { kind: "cap"; over: string } | { kind: "search"; point: Vec2; route?: Vec2[] } | { kind: "patrol"; area: Vec2; radiusM: number };
  /** 攻撃隊の札(PKG1。この出撃の間。同じ id の隊が1つの攻撃隊) */
  pkg?: import("./air-groups.js").PackageTag;
  /** 進入の向き:beam=舷側へ回り込んでから攻める(AIR2)。approached=回り込んだ */
  approach?: "beam";
  approached?: boolean;
  /** 協同攻撃の隊(AIR2)と、そろうのを待った秒 */
  sync?: boolean;
  syncWaitSec?: number;
  /** 護衛の任務(AIR2):同じ目標へ向かう攻撃隊について行く */
  escort?: boolean;
  /** 区域の哨戒・上空直衛で戦闘機も追う(掃討。AIR2) */
  sweep?: boolean;
  /** 迎え撃つ敵を追う距離(AIR2。守るものから) */
  pursuitM?: number;
  /** 制空の厚さ(CAP1):向かい始めた敵の機の ID と、まだ向かっていない敵への気づき(分) */
  chaseId?: string;
  spotMin?: number;
  /** 対潜哨戒(AIR2)と、この出撃で潜水艦を攻めた */
  asw?: boolean;
  aswAttacked?: boolean;
  /** 即時待機(AIR2):守るもの・迎え撃つ半径・1度に上げる機数 */
  alert?: { over: string; radiusM: number; aircraft: number };
  /** 即時待機から上げた隊 */
  scramble?: boolean;
  /** 反跳・低空爆撃(AIR3) */
  skip?: boolean;
  /** 急降下爆撃の任務で出た */
  dive?: boolean;
  /** 武装偵察・阻止の区域(AIR3):区域の内に見えた敵を叩く */
  armedRecon?: boolean;
  /** 吊光弾を落とす夜の攻撃(AIR3) */
  flares?: boolean;
  /** SEAD(AIR3):区域の内で撃った敵の地対空の陣地を対電波放射源の誘導弾で叩く */
  sead?: boolean;
  /** この出撃で給油を受けた(AIR3) */
  refueled?: boolean;
  /** 味方の電子妨害の機に守られている倍率(敵の電探の距離・電波誘導の誘導弾。ステップごとに付け直す。AIR3) */
  jam?: number;
  /** 命令で決めた飛ぶ高さ(任務プリセットか「詳しく」。省略は編制表の高さ。docs/air-missions.md の3) */
  altitude?: "low" | "medium" | "high";
  /** この出撃の任務プリセットの id */
  mission?: string;
  /** 索敵の残りの経由点(この順にたどる。最後が索敵の終わり)と、ぼんやり見えた艦を確かめに寄る点 */
  route?: Vec2[];
  probe?: Vec2;
  /** 区域の哨戒の円(この出撃の間) */
  area?: { center: Vec2; radiusM: number };
  /** 持ち場の任務(自動の交代):待機している元の隊が、持ち場の分遣が出ていなければ aircraft 機ずつ出し続ける。帰投の命令でやめる */
  standing?: { order: AirOrder; aircraft: number };
  /** 持ち場の任務で出した分遣 */
  relief?: boolean;
  /** 兵装の積み替えが済んだら出す命令(任務プリセットの兵装) */
  queued?: AirOrder;
  launchInSec?: number;
  /** 爆弾・魚雷を落とした(この出撃では、もう落とさない) */
  delivered?: boolean;
  /** この出撃で攻撃に入った時刻(秒)と、そのときの目標の位置(続けて来た攻撃隊の対空の飽和 antiAirSaturationWindowMinutes に使う) */
  attackStartSec?: number;
  attackPos?: Vec2;
  /** 兵装の積み替えの行き先の編制表(積み替えの途中。済むと unit.toe がこれになる)と、まだ始まっていない積み替えの時間(秒) */
  convertTo?: string;
  convertSec?: number;
  /** この出撃で攻撃に入った(帰り道に見つけた敵へ向かい直さない) */
  struck?: boolean;
  /** この出撃で撃った空対空の誘導弾(武器ごと。BVR2。積み直しで消える)と、次に撃てる時刻(秒) */
  aamFired?: Record<string, number>;
  aamReadyAt?: number;
  /** この隊を敵と識別した陣営(BVR2。交戦規則 bvr の識別。捉え続けている間だけ残る) */
  idBy?: string[];
  /** 対艦誘導弾を撃つ目標(誘導弾の届く所まで来た。次のステップの射撃で撃って帰る。CW6) */
  missileAt?: string;
  /** 帰り道に見つけた敵へ向かい直した(この出撃で一度だけ) */
  diverted?: boolean;
  /** 攻撃隊について行く護衛の戦闘機(シナリオの airEscort。この出撃の間) */
  escorting?: boolean;
  /** 攻撃する敵の ID(strike) */
  targetId?: string;
  /** 上空直衛で守る味方の ID(cap) */
  overId?: string;
  /** 行き先(strike は最後に知った目標の位置、search は索敵の地点) */
  point?: Vec2;
  /** 攻撃の残り時間(秒) */
  attackLeftSec?: number;
  /** 帰ってきて、母艦の甲板が空くのを上で待った秒(airGroups.deckClosedHoldMinutes) */
  holdSec?: number;
  /** 積み直しが終わる時刻(秒) */
  readyAt?: number;
  /** 上空直衛で上にいられる刻限(秒。過ぎたら帰投する) */
  untilSec?: number;
  /** 分けて出した隊の元の航空隊(帰って積み直しが済めば、同じ基地にいる元の隊に戻る) */
  detachOf?: string;
  /** 元の隊に戻った(このターンの終わりに盤から除く。損耗ではない) */
  merged?: boolean;
}

export interface NewUnit {
  id: string;
  side: string;
  branch: string;
  toe: string;
  pos: Vec2;
  facing: number;
  stance: string;
  formation?: Formation;
  entrenchment?: number;
  /** 疲労。省略すると0(元気) */
  fatigue?: number;
  /** 練度(ルールパックの training.levels のキー)。省略はルールパックの既定 */
  training?: string;
  /** 戦力・士気。省略すると1(シナリオの開始前に消耗していた部隊用) */
  strength?: number;
  morale?: number;
  /** 携行備蓄の割合。省略すると満タン */
  ammo?: number;
  fuel?: number;
  indirectAmmo?: number;
  moveMode?: MoveMode;
  /** 艦艇の戦隊の陣形。省略はルールパックの既定 */
  navalFormation?: string;
  /** 航空隊の基地(母艦の ID か陸の飛行場の位置)。航空隊だけ */
  air?: { baseId?: string; basePos?: Vec2; airfield?: { name: string; bearingDeg: number; distanceM: number } };
  /** 揚弾している榴弾(残りの分) */
  heLoaded?: number;
  /** 艦の魚雷の残り(シナリオで次発装填の数を書いたとき) */
  torpedoLoad?: { salvosLeft: number; readyAt: number };
  /** 艦の哨戒の点(繰り返し) */
  patrol?: Vec2[];
  /** 戦闘配置についていない */
  unready?: { alarmed: boolean; minutes: number };
}

export function createUnit(u: NewUnit): Unit {
  return {
    id: u.id,
    side: u.side,
    branch: u.branch,
    toe: u.toe,
    pos: { ...u.pos },
    facing: u.facing,
    formation: u.formation ?? "column",
    deployProgressSec: 0,
    entrenchment: u.entrenchment ?? 0,
    stance: u.stance,
    pendingStance: null,
    stanceTurns: 0,
    encircledTurns: 0,
    ...(u.training !== undefined ? { training: u.training } : {}),
    dugInSeconds: 0,
    strength: u.strength ?? 1,
    suppression: 0,
    morale: u.morale ?? 1,
    fatigue: u.fatigue ?? 0,
    ammo: u.ammo ?? 1,
    fuel: u.fuel ?? 1,
    indirectAmmo: u.indirectAmmo ?? 1,
    supplied: true,
    routed: false,
    revealed: false,
    movedLastTurn: false,
    route: [],
    moveMode: u.moveMode ?? "march",
    facingOnArrival: null,
    deployAfterStop: false,
    conditional: null,
    inContactWith: [],
    ...(u.navalFormation !== undefined ? { navalFormation: u.navalFormation } : {}),
    ...(u.heLoaded !== undefined ? { heLoaded: u.heLoaded } : {}),
    ...(u.torpedoLoad ? { torpedoLoad: { ...u.torpedoLoad } } : {}),
    ...(u.unready ? { unready: { ...u.unready } } : {}),
    ...(u.patrol && u.patrol.length > 0 ? { patrol: { points: u.patrol.map((p) => ({ ...p })), next: 0 }, moveMode: "combat" as const } : {}),
    ...(u.air ? { air: { ...u.air, ...(u.air.basePos ? { basePos: { ...u.air.basePos } } : {}), ...(u.air.airfield ? { airfield: { ...u.air.airfield } } : {}), status: "ready" as const } } : {}),
  };
}

export function cloneUnit(u: Unit): Unit {
  return {
    ...u,
    pos: { ...u.pos },
    route: u.route.map((p) => ({ ...p })),
    conditional: u.conditional === null ? null : structuredClone(u.conditional),
    inContactWith: [...u.inContactWith],
    ...(u.encircle ? { encircle: structuredClone(u.encircle) } : {}),
    ...(u.navalChange ? { navalChange: { ...u.navalChange } } : {}),
    ...(u.air ? { air: structuredClone(u.air) } : {}),
    ...(u.shipDamage ? { shipDamage: { ...u.shipDamage } } : {}),
    ...(u.hull ? { hull: structuredClone(u.hull) } : {}),
    ...(u.fc ? { fc: structuredClone(u.fc) } : {}),
    ...(u.ranging ? { ranging: { ...u.ranging } } : {}),
    ...(u.torpedoLoad ? { torpedoLoad: { ...u.torpedoLoad } } : {}),
    ...(u.missileLoad ? { missileLoad: { left: { ...u.missileLoad.left }, readyAt: u.missileLoad.readyAt } } : {}),
    ...(u.identifying ? { identifying: { ...u.identifying } } : {}),
    ...(u.unready ? { unready: { ...u.unready } } : {}),
    ...(u.patrol ? { patrol: { points: u.patrol.points.map((p) => ({ ...p })), next: u.patrol.next } } : {}),
    ...(u.combing ? { combing: structuredClone(u.combing) } : {}),
    ...(u.sub ? { sub: { ...u.sub, contact: { ...u.sub.contact } } } : {}),
    ...(u.asw ? { asw: { ...u.asw } } : {}),
    ...(u.wireEnd ? { wireEnd: { ...u.wireEnd } } : {}),
    ...(u.ambushTeam ? { ambushTeam: { ...u.ambushTeam, at: { ...u.ambushTeam.at } } } : {}),
    ...(u.shells ? { shells: Object.fromEntries(Object.entries(u.shells).map(([k, v]) => [k, { ...v }])) } : {}),
  };
}

/** 攻撃できるのは展開済みの部隊だけ(設計ルール10)。縦隊・展開中は攻撃できない。潰走中も撃たない */
export function canAttack(u: Unit): boolean {
  return u.formation === "deployed" && !u.routed;
}
