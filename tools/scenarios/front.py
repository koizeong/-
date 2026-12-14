"""
折れ線の前線に沿って位置を出す部品(4人用の大地図の作戦で使う)。

    F = Front([p0, p1, ...], toward=(x, y))
    F.along(t, m)   # 前線の t(0=始め・1=終わり。長さの割合)の所から、toward の側へ m(負なら反対側)
    F.line(m)       # 前線を toward の側へ m ずらした折れ線
    F.facing(m)     # m の側から前線の方を向く向き(度。北=0・東=90)

座標はシナリオの地図の座標(メートル。y は北が大きい)。
"""

import math


class Front:
    def __init__(self, pts, toward):
        self.pts = [(float(x), float(y)) for x, y in pts]
        self.seg = [math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(self.pts, self.pts[1:])]
        self.total = sum(self.seg)
        # toward の点が前線のどちら側か(前線の真ん中の区間の左手か右手か)で、法線の向きを決める
        mid = self.point(0.5)
        nx, ny = self._normal(0.5)
        self.sign = 1 if (toward[0] - mid[0]) * nx + (toward[1] - mid[1]) * ny >= 0 else -1

    def _locate(self, t):
        d = max(0.0, min(1.0, t)) * self.total
        for i, s in enumerate(self.seg):
            if d <= s or i == len(self.seg) - 1:
                return i, (d / s if s > 0 else 0.0)
            d -= s
        return len(self.seg) - 1, 1.0

    def point(self, t):
        i, f = self._locate(t)
        a, b = self.pts[i], self.pts[i + 1]
        return (a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f)

    def _normal(self, t):
        i, _ = self._locate(t)
        a, b = self.pts[i], self.pts[i + 1]
        dx, dy = b[0] - a[0], b[1] - a[1]
        ln = math.hypot(dx, dy) or 1.0
        return (dy / ln, -dx / ln)

    def along(self, t, m=0.0):
        x, y = self.point(t)
        nx, ny = self._normal(t)
        return (round(x + nx * m * self.sign), round(y + ny * m * self.sign))

    def line(self, m, n=24):
        return [self.along(k / n, m) for k in range(n + 1)]

    def facing(self, t, m):
        """前線から m の側(m>0 は toward の側)にいる部隊が、前線の方を向く向き"""
        nx, ny = self._normal(t)
        s = -self.sign if m > 0 else self.sign
        return round(math.degrees(math.atan2(nx * s, ny * s))) % 360
