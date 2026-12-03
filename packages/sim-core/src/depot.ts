/** 司令部・集積所。道路ノードに置かれ、大きな備蓄を持つ。敵に押さえられると奪われる */
export interface Depot {
  id: string;
  side: string;
  nodeId: string;
  ammoT: number;
  fuelT: number;
  /**
   * 1日に入ってくる量(トン。ユーザー判断 2026-12)。上陸の海岸・鉄道の終点・港など、後方から届く分。
   * ターンごとに時間の割合だけ在庫に足す。省略は0(始めの在庫だけ。孤立した守備隊など)
   */
  ammoPerDayT?: number;
  fuelPerDayT?: number;
  /** 工兵資材(地雷・鉄条網。トン)と1日に入ってくる量。省略は0 */
  engineerT?: number;
  engineerPerDayT?: number;
}
