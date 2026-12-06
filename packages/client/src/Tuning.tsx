/**
 * 「調整中」の札(ユーザー判断 2026-12)。戦争モードと、ナポレオン戦争・百年戦争の時代ルールで戦うもの(作戦・戦役・戦場を作るの編成)に付ける。
 * 中身の一言はデータ(ルールパック・戦争の定義の tuning)から。調整が済んだらデータから消せば札も消える
 */
export function TuningTag({ note, testId }: { note?: string | undefined; testId?: string }) {
  if (!note) return null;
  return (
    <span className="tuning-tag" title={note} data-testid={testId ?? "tuning-tag"}>
      調整中
    </span>
  );
}

/** 説明の欄に出す、札と一言 */
export function TuningNote({ note, testId }: { note?: string | undefined; testId?: string }) {
  if (!note) return null;
  return (
    <p className="tuning-note" data-testid={testId ?? "tuning-note"}>
      <span className="tuning-tag">調整中</span> {note}
    </p>
  );
}

/** 装備編成(武器の開発・連隊テンプレート・差し替え・おまかせ・配属)はまるごと調整中(ユーザー判断 2026-12。済んだらここを空にすれば札が消える) */
export const DEVELOPMENT_TUNING = "装備編成(武器の開発・連隊テンプレート・差し替え・おまかせ編成・配属)はまだ調整中です。点数や強さの釣り合いが変わることがあります";

/** 選択肢の名前に添える(<option> には札を置けないので文字で) */
export const withTuning = (name: string, note?: string) => (note ? `${name}【調整中】` : name);
