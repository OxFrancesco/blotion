# The scene of examples/bench.blood in Manim Community, for bench/run.sh.
from manim import *
import numpy as np

class Bench(Scene):
    def construct(self):
        self.camera.background_color = "#0e1116"
        eq = MathTex(r"x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}", font_size=72)
        self.play(Write(eq), run_time=1.5)
        eq2 = MathTex(r"f(x) = \frac{1}{2} \sin(2x) + \frac{x}{4}", font_size=48).to_edge(UP)
        self.play(Transform(eq, eq2), run_time=1)
        ax = Axes(x_range=[-4, 4, 1], y_range=[-2, 2, 1], x_length=10, y_length=5, axis_config={"stroke_width": 2.5}).shift(DOWN * 0.6)
        f = lambda x: 0.5 * np.sin(2 * x) + x / 4
        graph = ax.plot(f, x_range=[-4, 4], color=BLUE, stroke_width=4)
        self.play(Create(ax), run_time=1)
        self.play(Create(graph), run_time=1.5)
        t = ValueTracker(-3.5)
        def touch():
            x = t.get_value(); d = 1e-5
            a, b = ax.c2p(x - d, f(x - d)), ax.c2p(x + d, f(x + d))
            u = (b - a) / np.linalg.norm(b - a) * 1.5
            p = ax.c2p(x, f(x))
            return VGroup(Line(p - u, p + u, color=YELLOW, stroke_width=4), Dot(p, radius=0.08))
        line = always_redraw(touch)
        self.add(line)
        self.play(t.animate.set_value(3.5), run_time=3)
        line.clear_updaters()
        self.play(FadeOut(ax), FadeOut(graph), FadeOut(line), run_time=0.5)
        squares = VGroup(*[Square(0.7, color=TEAL, fill_opacity=0.5) for _ in range(24)]).arrange_in_grid(4, 6, buff=0.3).shift(DOWN * 0.6)
        self.play(LaggedStart(*[FadeIn(s, shift=UP * 0.3) for s in squares], lag_ratio=0.15), run_time=1.5)
        rings = VGroup(*[Circle(0.35, color=RED, fill_opacity=0.5).move_to(s) for s in squares])
        self.play(*[Transform(s, r) for s, r in zip(squares, rings)], run_time=1.5)
        self.wait(1)
