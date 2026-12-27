"""Makes the sample "photographs" of the demo with Blender's Cycles. Every scene is our own
3D model, so there is no real person, place or photograph in any of them.

    uv run --no-project --python 3.13 --with bpy==5.3.1 --with pillow --with numpy \\
        python tools/photos/render.py [name ...] [--draft] [--out DIR]
"""

import argparse
import math
import random
import sys
import tempfile
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "plants"))
import grow  # noqa: E402
import render as plants  # noqa: E402

rng = random.Random(4)


def rgb(text):
    return (*grow.rgb(text), 1)


def paint(colour, rough=0.6, metal=0.0, glow=0.0, bump=0.0, scale=40, mottle=None):
    m = bpy.data.materials.new("m")
    m.use_nodes = True
    n, link = m.node_tree.nodes, m.node_tree.links
    skin = n["Principled BSDF"]
    skin.inputs["Base Color"].default_value = rgb(colour)
    skin.inputs["Roughness"].default_value = rough
    skin.inputs["Metallic"].default_value = metal
    if glow:
        skin.inputs["Emission Color"].default_value = rgb(colour)
        skin.inputs["Emission Strength"].default_value = glow
    if bump or mottle:
        noise = n.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = scale
        noise.inputs["Detail"].default_value = 8
        if bump:
            b = n.new("ShaderNodeBump")
            b.inputs["Strength"].default_value = bump
            link.new(noise.outputs[0], b.inputs["Height"])
            link.new(b.outputs[0], skin.inputs["Normal"])
        if mottle:
            ramp = n.new("ShaderNodeValToRGB")
            ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = 0.35, 0.68
            ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = (
                rgb(colour),
                rgb(mottle),
            )
            link.new(noise.outputs[0], ramp.inputs[0])
            link.new(ramp.outputs[0], skin.inputs["Base Color"])
    return m


def done(m, smooth=False):
    o = bpy.context.object
    o.data.materials.append(m)
    if smooth:
        bpy.ops.object.shade_smooth()
    return o


def box(at, size, m, turn=0.0, tilt=0.0, soft=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at, rotation=(tilt, 0, turn))
    o = done(m)
    o.scale = size
    if soft:
        b = o.modifiers.new("b", "BEVEL")
        b.width, b.segments = soft, 3
    return o


def ball(at, r, m, stretch=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=at, segments=24, ring_count=12)
    o = done(m, True)
    o.scale = stretch
    return o


def disc(at, r, h, m, soft=0.0, sides=64):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, location=at, vertices=sides)
    o = done(m, not soft)
    if soft:
        b = o.modifiers.new("b", "BEVEL")
        b.width, b.segments = soft, 3
    return o


def ring(at, r, thin, m):
    bpy.ops.mesh.primitive_torus_add(
        location=at, major_radius=r, minor_radius=thin, major_segments=96
    )
    return done(m, True)


def cord(points, r, m):
    c = bpy.data.curves.new("c", "CURVE")
    c.dimensions, c.bevel_depth, c.bevel_resolution = "3D", r, 3
    line = c.splines.new("NURBS")
    line.points.add(len(points) - 1)
    for p, q in zip(line.points, points, strict=False):
        p.co = (*q, 1)
    line.use_endpoint_u = True
    o = bpy.data.objects.new("c", c)
    c.materials.append(m)
    bpy.context.collection.objects.link(o)
    return o


def turned(profile, at, m):
    a = np.linspace(0, 2 * math.pi, 72, endpoint=False)
    v = [
        (at[0] + r * math.cos(q), at[1] + r * math.sin(q), at[2] + z) for r, z in profile for q in a
    ]
    n = len(a)
    f = [
        (i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j)
        for i in range(len(profile) - 1)
        for j in range(n)
    ]
    mesh = bpy.data.meshes.new("t")
    mesh.from_pydata(v, [], f)
    mesh.materials.append(m)
    mesh.polygons.foreach_set("use_smooth", np.ones(len(f), bool))
    o = bpy.data.objects.new("t", mesh)
    bpy.context.collection.objects.link(o)
    return o


def lamp(at, aim, size, watts, colour="#fff1dc", kind="AREA"):
    light = bpy.data.lights.new("l", kind)
    light.energy, light.color = watts, rgb(colour)[:3]
    if kind == "AREA":
        light.size = size
    elif kind == "SUN":
        light.angle = size
    else:
        light.shadow_soft_size = size
    o = bpy.data.objects.new("l", light)
    o.location = at
    o.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(o)


def sky(stops, strength=1.0):
    """Colours from the horizon (0) up (1)."""
    w = bpy.data.worlds.new("w")
    w.use_nodes = True
    n, link = w.node_tree.nodes, w.node_tree.links
    at, split, ramp = (
        n.new("ShaderNodeTexCoord"),
        n.new("ShaderNodeSeparateXYZ"),
        n.new("ShaderNodeValToRGB"),
    )
    link.new(at.outputs["Generated"], split.inputs[0])
    link.new(split.outputs[2], ramp.inputs[0])
    e = ramp.color_ramp.elements
    while len(e) < len(stops):
        e.new(0.5)
    for one, (where, colour) in zip(e, stops, strict=False):
        one.position, one.color = where, rgb(colour)
    link.new(ramp.outputs[0], n["Background"].inputs[0])
    n["Background"].inputs[1].default_value = strength
    bpy.context.scene.world = w


def camera(at, aim, lens=50, focus=None, blur=2.8):
    c = bpy.data.cameras.new("c")
    c.lens = lens
    o = bpy.data.objects.new("c", c)
    o.location = at
    o.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    if focus:
        c.dof.use_dof = True
        c.dof.focus_distance = (Vector(focus) - Vector(at)).length
        c.dof.aperture_fstop = blur
    bpy.context.collection.objects.link(o)
    bpy.context.scene.camera = o


def plant(kind, g, sig, at, size):
    scene = bpy.context.scene
    names = ("leaf", "gloss", "stem", "petal", "pot", "soil", "wood")
    for thing, _ in plants.place(
        scene, {n: plants.material(n) for n in names}, grow.make(kind, g, sig)
    ):
        thing.location, thing.scale = at, (size,) * 3


# --- the scenes ---------------------------------------------------------------------------


def hibiscus():
    sky([(0, "#8fae7a"), (0.5, "#cfe0b8"), (1, "#a8c6d8")], 0.7)
    plant("hibiscus", 1.0, 1.0, (0, 0, 0), 1)
    for _ in range(60):  # more garden, far out of focus
        ball(
            (rng.uniform(-5, 5), rng.uniform(4, 8), rng.uniform(-1, 4)),
            rng.uniform(0.3, 0.9),
            paint(rng.choice(["#2f5a2c", "#4c7d38", "#7ba04c", "#26452a"])),
        )
    lamp((-4, -5, 6), (0, 0, 1.7), 0.05, 4, "#ffeccc", "SUN")
    camera((0.35, -2.6, 2.15), (0.02, 0, 1.92), 70, (0, -0.55, 1.95), 1.4)


def rangoli():
    sky([(0, "#ffe2bd"), (1, "#cfe0f2")], 0.35)
    box((0, 0, -0.5), (14, 14, 1), paint("#7a4634", 0.9, bump=0.35, scale=14, mottle="#93573f"))
    powders = [paint(c, 0.95) for c in ("#fbf6ea", "#e0357a", "#f5b21e", "#2f9c5a", "#7a3fb0")]

    def line(points, m, r=0.030):
        cord([(x, y, 0.004) for x, y in points], r, m)

    def fill(x, y, turn, long, wide, m):
        o = ball((x, y, 0.0), 1, m, (long, wide, 0.022))
        o.rotation_euler = (0, 0, turn)

    for count, r, long, wide, m, off in (
        (16, 1.86, 0.34, 0.17, 1, 0),
        (16, 1.42, 0.30, 0.15, 2, 0.5),
        (8, 0.92, 0.36, 0.19, 4, 0),
        (8, 0.56, 0.24, 0.12, 3, 0.5),
    ):
        for i in range(count):
            a = 2 * math.pi * (i + off) / count
            x, y = r * math.cos(a), r * math.sin(a)
            fill(x, y, a, long, wide, powders[m])
            line(
                [
                    (
                        x
                        + math.cos(a) * long * 1.12 * math.cos(q)
                        - math.sin(a) * wide * 1.2 * math.sin(q),
                        y
                        + math.sin(a) * long * 1.12 * math.cos(q)
                        + math.cos(a) * wide * 1.2 * math.sin(q),
                    )
                    for q in np.linspace(0, 2 * math.pi, 24)
                ],
                powders[0],
                0.017,
            )
    for r in (0.28, 1.16, 2.3):
        ring((0, 0, 0), r, 0.024, powders[0])
    fill(0, 0, 0, 0.22, 0.22, powders[2])
    clay, wick = paint("#8d3f28", 0.8), paint("#ffb347", glow=26)
    for i in range(8):
        a = 2 * math.pi * (i + 0.5) / 8
        at = (2.62 * math.cos(a), 2.62 * math.sin(a), 0)
        turned(
            [(0.02, 0.01), (0.13, 0.02), (0.20, 0.11), (0.18, 0.11), (0.11, 0.05), (0.01, 0.05)],
            at,
            clay,
        )
        ball((at[0], at[1], 0.17), 0.030, wick, (1, 1, 2.2))
        lamp((at[0], at[1], 0.26), (0, 0, 0), 0.03, 7, "#ff9a3c", "POINT")
    for _ in range(240):  # some of the powder went where it liked
        a, r = rng.random() * 6.28, 2.3 * math.sqrt(rng.random()) * 1.1
        ball((r * math.cos(a), r * math.sin(a), 0), rng.uniform(0.004, 0.012), rng.choice(powders))
    lamp((-5, 3, 4), (0, 0, 0), 3, 260, "#ffd7a3")
    camera((0.7, -4.5, 4.4), (0, -0.12, 0), 45, (0, -0.3, 0), 4)


def maggi():
    sky([(0, "#ffdcae"), (1, "#51403a")], 0.25)
    box((0, 0, -0.5), (12, 12, 1), paint("#5b3a26", 0.45, bump=0.08, scale=5, mottle="#75492e"))
    steel = paint("#d5d7d8", 0.2, 1.0)
    turned(
        [
            (0.02, 0.02),
            (0.55, 0.03),
            (0.60, 0.0),
            (0.66, 0.05),
            (1.0, 0.40),
            (1.22, 0.78),
            (1.27, 0.79),
            (1.22, 0.75),
            (0.98, 0.36),
            (0.6, 0.08),
            (0.02, 0.07),
        ],
        (0, 0, 0),
        steel,
    )
    disc((0, 0, 0.52), 1.05, 0.02, paint("#c9791f", 0.12))
    for _i in range(210):
        a, r = rng.random() * 6.28, 0.72 * math.sqrt(rng.random())
        x, y, spin = r * math.cos(a), r * math.sin(a), rng.random() * 6.28
        z = 0.56 + 0.19 * (1 - r / 0.95) + rng.uniform(-0.03, 0.05)
        points = []
        for j in range(11):
            q = spin + j * 0.7
            size = 0.13 + 0.05 * math.sin(j)
            points.append(
                (
                    x + size * math.cos(q) + 0.012 * j,
                    y + size * math.sin(q),
                    z + 0.028 * math.sin(j * 2.1),
                )
            )
        cord(points, 0.0185, paint(rng.choice(["#f0c04e", "#e8b23c", "#f6cf6a"]), 0.3))
    bits = [("#3f8f36", 0.035), ("#e2662a", 0.045), ("#4aa03c", 0.05), ("#b3261c", 0.03)]
    for _ in range(70):
        a, r = rng.random() * 6.28, 0.78 * math.sqrt(rng.random())
        c, s = rng.choice(bits)
        ball((r * math.cos(a), r * math.sin(a), 0.80 - 0.17 * r), s, paint(c, 0.35), (1, 1, 0.55))
    fork = paint("#e4e5e6", 0.15, 1.0)
    cord([(0.1, 0.1, 0.82), (0.7, 0.35, 0.96), (1.5, 0.75, 1.15), (2.1, 1.0, 1.24)], 0.035, fork)
    box((-2.3, 1.5, 0.05), (1.5, 2.0, 0.09), paint("#20355c", 0.7), 0.35, soft=0.02)
    box((-2.3, 1.5, 0.13), (1.42, 1.92, 0.07), paint("#f1ead9", 0.9), 0.35)
    turned(
        [(0.01, 0), (0.33, 0), (0.36, 0.8), (0.33, 0.8), (0.3, 0.06), (0.01, 0.06)],
        (1.9, 2.0, 0),
        paint("#b4583a", 0.35),
    )
    lamp((-2.5, 2.6, 3.4), (0, 0, 0.5), 1.0, 420, "#ffd19a")
    lamp((3, -2.5, 3), (0, 0, 0.5), 2.0, 110, "#c4d2ff")
    camera((0.2, -3.5, 2.75), (0.05, 0.1, 0.45), 50, (0, -0.3, 0.75), 1.8)


def water(colour, y0, y1, z=0.0):
    """Sea from y0 out to y1, with small waves."""
    bpy.ops.mesh.primitive_grid_add(
        x_subdivisions=2, y_subdivisions=2, size=1, location=(0, (y0 + y1) / 2, z)
    )
    m = paint(colour, 0.12)
    n, link = m.node_tree.nodes, m.node_tree.links
    at, stretch, wave, b = (
        n.new("ShaderNodeTexCoord"),
        n.new("ShaderNodeMapping"),
        n.new("ShaderNodeTexNoise"),
        n.new("ShaderNodeBump"),
    )
    stretch.inputs["Scale"].default_value = (0.7, 2.4, 1)
    wave.inputs["Scale"].default_value, wave.inputs["Detail"].default_value = 1.6, 6
    b.inputs["Strength"].default_value, b.inputs["Distance"].default_value = 0.5, 0.25
    link.new(at.outputs["Object"], stretch.inputs[0])
    o = done(m)
    o.scale = (400, y1 - y0, 1)
    bpy.ops.object.transform_apply(scale=True)
    link.new(stretch.outputs[0], wave.inputs["Vector"])
    link.new(wave.outputs[0], b.inputs["Height"])
    link.new(b.outputs[0], n["Principled BSDF"].inputs["Normal"])


def palm(at, tall, lean):
    trunk, leaf = paint("#2c2018", 0.9), paint("#1f3a1f", 0.7)
    top = (at[0] + lean, at[1], at[2] + tall)
    cord([at, (at[0] + lean * 0.2, at[1], at[2] + tall * 0.5), top], 0.10, trunk)
    for i in range(13):
        a = i * 2.4
        for s in np.linspace(0.12, 1, 26):
            x, y = math.cos(a) * 1.9 * s, math.sin(a) * 1.9 * s
            z = 0.65 * s - 1.35 * s * s
            for side in (-1, 1):
                w = 0.55 * math.sin(math.pi * min(1, s * 0.92 + 0.05))
                p = (top[0] + x, top[1] + y, top[2] + z)
                q = (
                    p[0] - math.sin(a) * w * side + x * 0.12,
                    p[1] + math.cos(a) * w * side + y * 0.12,
                    p[2] - 0.35 * w,
                )
                cord([p, q], 0.022, leaf)


def beach():
    sky([(0, "#ffe9cf"), (0.12, "#bfe0ea"), (0.6, "#5aa3d0"), (1, "#3578b0")], 0.9)
    sand = paint("#d9b784", 0.95, bump=0.6, scale=6, mottle="#e6cb9e")
    box((0, 0, -0.52), (60, 14, 1), sand, tilt=0.02)
    water("#1f7f8c", 5.2, 400, -0.05)
    foam = paint("#ffffff", 0.9, bump=0.8, scale=9)
    for k in range(3):
        cord(
            [
                (
                    x,
                    5.3 + k * 1.5 + 0.35 * math.sin(x * 0.7 + k * 2) + 0.12 * math.sin(x * 2.3),
                    0.0,
                )
                for x in np.linspace(-14, 14, 70)
            ],
            0.07 - 0.012 * k,
            foam,
        )
    straps = ["#e0503a", "#2b6fb5", "#f0b52c", "#3b8f5c"]
    for i in range(4):  # four pairs of slippers in a row
        for s in (0, 1):
            x = -1.86 + i * 1.02 + s * 0.36
            y = -2.15 + 0.10 * math.sin(i * 3 + s)
            o = ball(
                (x, y, 0.02), 1, paint("#3a2a20" if i % 2 else "#6b4a33", 0.8), (0.145, 0.33, 0.03)
            )
            o.rotation_euler = (0, 0, rng.uniform(-0.16, 0.16))
            for side in (-1, 1):
                cord(
                    [
                        (x, y + 0.17, 0.05),
                        (x + side * 0.09, y + 0.08, 0.10),
                        (x + side * 0.125, y - 0.08, 0.05),
                    ],
                    0.018,
                    paint(straps[i], 0.5),
                )
    lamp((-6, 4, 7), (0, 0, 0), 0.03, 4.5, "#fff0d6", "SUN")
    camera((0.1, -5.2, 1.75), (0, 1.5, 0.35), 32, (0, -2.1, 0), 4)


def sunset():
    sky(
        [(0, "#ff8a3a"), (0.06, "#ff9d55"), (0.22, "#e0607a"), (0.5, "#6b4a8a"), (1, "#2a2f5e")],
        1.0,
    )
    water("#2a2440", -20, 900)
    ball((6, 260, 11.5), 9, paint("#ffd27a", glow=9))
    lamp((6, 260, 14), (0, 0, 0), 0.03, 3, "#ff9a50", "SUN")
    dark = paint("#17131f", 0.95)
    box((0, -13.2, -0.35), (60, 7, 1), dark)
    palm((-3.6, -9.8, 0), 5.4, 0.8)
    palm((-5.4, -9.0, 0), 4.2, -0.5)
    palm((5.6, -8.6, 0), 4.9, -0.9)
    hull = paint("#1b1522", 0.8)
    for x, y, s in ((3.2, 14, 1.0), (-6, 38, 1.2)):  # two fishing boats
        cord(
            [
                (x - 1.7 * s, y, 0.75 * s),
                (x - s, y, 0.18 * s),
                (x + s, y, 0.18 * s),
                (x + 1.7 * s, y, 0.75 * s),
            ],
            0.22 * s,
            hull,
        )
        cord([(x, y, 0.1), (x + 0.1, y, 2.5 * s)], 0.035 * s, hull)
    camera((0, -19, 2.0), (0.6, 40, 7.5), 38)


def kites():
    sky([(0, "#ffe6c4"), (0.2, "#bcdcf0"), (0.7, "#5f9fd6"), (1, "#3b78b8")], 1.0)
    colours = ["#e23c5a", "#f5b21e", "#2f9c5a", "#7a3fb0", "#f07030", "#2a7fc0", "#f4f0e2"]
    spots = [
        (-2.4, 9, 5.6, 1.5),
        (1.5, 7, 4.7, 1.35),
        (3.6, 13, 7.6, 1.4),
        (-0.6, 16, 8.0, 1.2),
        (-5, 17, 7.4, 1.1),
        (6.3, 20, 9.4, 1.0),
    ]
    for i, (x, y, z, s) in enumerate(spots):
        a = 0.35 * math.sin(i * 2.2)
        for k in range(4):  # a paper square in four colours
            q = [a + math.pi / 2 * (k + j) for j in (0, 1)]
            mesh = bpy.data.meshes.new("k")
            pts = [(x, y - 0.12, z)] + [
                (x + s * 0.72 * math.sin(p), y, z + s * 0.72 * math.cos(p)) for p in q
            ]
            mesh.from_pydata(pts, [], [(0, 1, 2)])
            mesh.materials.append(paint(colours[(i + (k % 2) * 3) % 7], 0.6, glow=0.22))
            bpy.context.collection.objects.link(bpy.data.objects.new("k", mesh))
        stick = paint("#c9a56a", 0.7)
        for p in (a, a + math.pi / 2):
            cord(
                [
                    (x - s * 0.72 * math.sin(p), y - 0.03, z - s * 0.72 * math.cos(p)),
                    (x, y - 0.16, z),
                    (x + s * 0.72 * math.sin(p), y - 0.03, z + s * 0.72 * math.cos(p)),
                ],
                0.014,
                stick,
            )
        tail = [
            (
                x - s * 0.72 * math.sin(a) + 0.16 * math.sin(j * 1.1 + i),
                y,
                z - s * 0.72 * math.cos(a) - 0.16 * j,
            )
            for j in range(11)
        ]
        cord(tail, 0.02, paint(colours[(i + 2) % 7], 0.6, glow=0.2))
        cord(
            [
                (x, y - 0.1, z),
                (x * 0.6, y * 0.6, z * 0.45 + 0.4),
                (x * 0.35 + 0.3 * i - 0.8, 0.5, 0.5),
            ],
            0.0035,
            paint("#ffffff"),
        )
    walls = ["#d8a47a", "#c98d7a", "#e2c79a", "#a9b8a4", "#c4a9a0", "#dcd0b8"]
    for i in range(26):
        x, y, h = -13 + (i % 13) * 2.2, 12 + (i // 13) * 6, rng.uniform(1.4, 3.6)
        box(
            (x, y, h / 2 - 1),
            (2.0, 3, h + 1),
            paint(walls[i % 6], 0.95, bump=0.1),
            rng.uniform(-0.05, 0.05),
        )
        for k in range(2):
            box(
                (x - 0.45 + 0.9 * k, y - 1.52, h * 0.55 - 0.6),
                (0.42, 0.05, 0.6),
                paint("#3b3a40", 0.3),
            )
        if i % 3 == 0:
            disc((x + 0.3, y, h - 0.1), 0.42, 0.8, paint("#22242a", 0.7))
    box((0, 1.8, -0.35), (16, 0.25, 0.8), paint("#c9836a", 0.95, bump=0.3, scale=20))
    lamp((-8, -3, 9), (0, 9, 3), 0.03, 4, "#ffeccc", "SUN")
    camera((0, -4.8, 1.35), (0.2, 9, 4.3), 32, (0, 9, 4.6), 6)


def oldhouse():
    sky([(0, "#f7e3c0"), (0.4, "#d9d2bd"), (1, "#9fb3bd")], 0.8)
    box((0, 0, -0.55), (60, 40, 1), paint("#a2714c", 0.98, bump=0.5, scale=5, mottle="#b98a5f"))
    wall, wood, step = (
        paint("#efe3c8", 0.95, bump=0.15, scale=9, mottle="#dccba6"),
        paint("#4a2f1e", 0.6),
        paint("#8c4a34", 0.8),
    )
    box((0, 3.2, 1.35), (8.4, 4.4, 2.9), wall)
    box((0, 0.45, 0.12), (8.6, 1.6, 0.36), step, soft=0.03)
    box((0, -0.55, 0.0), (1.9, 0.6, 0.22), step, soft=0.03)
    tiles = [paint(c, 0.85) for c in ("#a8492e", "#b85a38", "#93402a", "#a45134")]
    for row in range(17):  # rows of half-round tiles
        y, z = -0.55 + row * 0.24, 2.42 + row * 0.115
        for col in range(44):
            bpy.ops.mesh.primitive_cylinder_add(
                radius=0.115,
                depth=0.34,
                vertices=10,
                location=(-4.73 + col * 0.22, y, z),
                rotation=(math.radians(-64.5), 0, 0),
            )
            done(rng.choice(tiles), True)
    box((0, -0.50, 2.30), (9.3, 0.10, 0.14), wood)
    for x in (-3.9, -1.35, 1.35, 3.9):
        turned(
            [
                (0.17, 0),
                (0.17, 0.12),
                (0.10, 0.2),
                (0.12, 1.0),
                (0.09, 1.75),
                (0.15, 1.85),
                (0.17, 2.0),
            ],
            (x, -0.12, 0.3),
            wood,
        )
    box((0, 0.98, 1.22), (1.15, 0.1, 1.95), paint("#2c5a4c", 0.6))
    for s in (-0.28, 0.28):
        for z in (0.8, 1.6):
            box((s, 0.90, z), (0.40, 0.05, 0.62), paint("#376b5a", 0.6), soft=0.01)
    box((0, 0.95, 2.24), (1.4, 0.16, 0.12), wood)
    for x in (-2.6, 2.6):
        box((x, 0.98, 1.4), (1.15, 0.08, 1.1), paint("#2a211a", 0.8))
        for k in range(6):
            box((x - 0.45 + 0.18 * k, 0.92, 1.4), (0.035, 0.05, 1.1), wood)
    marigold = [paint("#f0a01e", 0.8), paint("#e8c22c", 0.8)]
    for k in range(29):
        s = -1 + 2 * k / 28
        ball((s * 0.72, 0.84, 2.16 - 0.20 * (1 - s * s) - 0.0), 0.05, marigold[k % 2])
    white = paint("#fbf6ea", 0.95)
    for i in range(4):  # a kolam before the steps
        ring(
            (
                0.42 * math.cos(i * math.pi / 2 + 0.78),
                -1.9 + 0.42 * math.sin(i * math.pi / 2 + 0.78),
                -0.045,
            ),
            0.42,
            0.014,
            white,
        )
    plant("tulsi", 0.86, 0.3, (1.75, -1.15, -0.10), 0.72)
    palm((-6.6, 5.5, -0.1), 6.6, 0.7)
    lamp((-7, -8, 8), (0, 0, 1), 0.05, 5.2, "#ffe8c4", "SUN")
    camera((1.4, -9.6, 1.75), (0.15, 0, 1.55), 44, (0, -0.6, 1.2), 5)


def festival():
    sky([(0, "#2c2250"), (0.4, "#141534"), (1, "#080a1c")], 0.5)
    box((0, 10, -0.5), (12, 40, 1), paint("#2a2527", 0.35, bump=0.2, scale=12))
    walls = ["#a5533c", "#7a4a78", "#b8863a", "#3f6a72", "#9c4560"]
    warm = paint("#ffc46a", glow=5)
    for i in range(12):
        for side in (-1, 1):
            y, h = 1 + i * 2.6, rng.uniform(3.2, 5.2)
            box((side * 4.3, y, h / 2), (2.6, 2.5, h), paint(rng.choice(walls), 0.9, bump=0.15))
            box((side * 2.97, y, 1.0), (0.06, 0.9, 1.7), paint("#2b1a12"))
            for k in range(2):
                box(
                    (side * 2.97, y - 0.55 + k * 1.1, 2.6),
                    (0.06, 0.55, 0.75),
                    warm if rng.random() < 0.7 else paint("#20202c"),
                )
            cloth = turned(
                [(0.02, 0), (0.06, 0.02), (0.10, 0.14), (0.02, 0.17)],
                (side * 2.6, y + 0.5, 0.0),
                paint("#8d3f28"),
            )
            cloth.name = "diya"
            ball((side * 2.6, y + 0.5, 0.20), 0.03, paint("#ffb347", glow=40), (1, 1, 2))
    bulbs = [
        paint(c, glow=g)
        for c, g in (("#ffcf70", 32), ("#ff8a50", 26), ("#ff6f9a", 24), ("#8fe0a8", 20))
    ]
    for row in range(13):
        y = 0.6 + row * 1.9
        for k in range(19):
            s = -1 + 2 * k / 18
            ball(
                (s * 3.0, y + 0.2 * math.sin(k), 3.75 - 0.75 * (1 - s * s)),
                0.042,
                bulbs[(row + k // 5) % 4],
            )
    lamp((0, 4, 3.4), (0, 4, 0), 2.5, 160, "#ffb46a")
    lamp((0, 13, 3.4), (0, 13, 0), 2.5, 200, "#ff9a5a")
    camera((0.3, -4.2, 1.5), (0, 8, 1.95), 38, (0, 4.5, 2), 1.1)


def carrom():
    sky([(0, "#ffe7c8"), (1, "#93a9b8")], 0.35)
    box((0, 0, -0.62), (14, 14, 1), paint("#7f4a32", 0.8, bump=0.2, scale=9, mottle="#8d583c"))
    ply, frame, ink = (
        paint("#e2bd84", 0.28, bump=0.03, scale=3, mottle="#d6ab6c"),
        paint("#4a2718", 0.4),
        paint("#2a1a14", 0.6),
    )
    red = paint("#b3271e", 0.5)
    box((0, 0, -0.06), (4, 4, 0.1), ply)
    for a in range(4):
        q = a * math.pi / 2
        box((2.1 * math.cos(q), 2.1 * math.sin(q), 0.02), (0.24, 4.44, 0.28), frame, q, soft=0.03)
        x, y = (
            1.76 * math.cos(q + math.pi / 4) * math.sqrt(2),
            1.76 * math.sin(q + math.pi / 4) * math.sqrt(2),
        )
        disc((x, y, -0.0095), 0.19, 0.006, paint("#120c0a", 1))
        for off in (1.36, 1.50):
            p = [
                (off * math.cos(q) - s * math.sin(q), off * math.sin(q) + s * math.cos(q), -0.009)
                for s in (-1.05, 1.05)
            ]
            cord(p, 0.008, ink)
        for s in (-1.1, 1.1):
            disc(
                (
                    1.43 * math.cos(q) - s * math.sin(q),
                    1.43 * math.sin(q) + s * math.cos(q),
                    -0.0095,
                ),
                0.075,
                0.006,
                red,
            )
        d = q + math.pi / 4
        cord(
            [
                (0.95 * math.cos(d), 0.95 * math.sin(d), -0.009),
                (1.95 * math.cos(d), 1.95 * math.sin(d), -0.009),
            ],
            0.007,
            ink,
        )
    ring((0, 0, -0.012), 0.58, 0.009, ink)
    ring((0, 0, -0.012), 0.13, 0.009, red)
    coins = [paint("#e9d9b8", 0.35), paint("#2b211d", 0.35), paint("#c4302b", 0.3)]
    spots = [
        (0.05, 0.02, 2),
        (0.30, 0.10, 0),
        (-0.18, 0.22, 1),
        (0.14, -0.25, 0),
        (-0.28, -0.10, 1),
        (0.42, -0.2, 1),
        (-0.5, 0.35, 0),
        (0.85, 0.75, 1),
        (-0.95, 0.9, 0),
        (1.12, -0.55, 0),
        (-1.0, -0.62, 1),
        (0.25, 1.05, 1),
        (-0.15, -0.8, 0),
        (1.55, 1.42, 1),
    ]
    for x, y, c in spots:
        disc((x, y, 0.03), 0.105, 0.065, coins[c], 0.012)
        ring((x, y, 0.062), 0.058, 0.005, coins[1 - c] if c < 2 else coins[0])
    disc((0.35, -1.43, 0.035), 0.142, 0.08, paint("#f0ece0", 0.15), 0.015)
    ring((0.35, -1.43, 0.076), 0.085, 0.007, paint("#2a5fa8"))
    turned(
        [(0.01, 0), (0.24, 0), (0.30, 0.55), (0.27, 0.55), (0.2, 0.05), (0.01, 0.05)],
        (2.9, 1.5, -0.12),
        paint("#d9d9d6", 0.2, 1.0),
    )
    disc((2.9, 1.5, 0.33), 0.25, 0.02, paint("#8a5430", 0.2))
    lamp((-3.5, 3.4, 4), (0, 0, 0), 1.4, 330, "#ffdcaa")
    camera((0.9, -4.0, 2.6), (0.1, -0.15, -0.1), 45, (0.25, -0.6, 0), 2.2)


def train():
    sky([(0, "#fbe6c2"), (0.35, "#b9d6dc"), (1, "#7fb0c8")], 1.0)
    green = [
        paint(c, 0.9, bump=0.4, scale=8, mottle=m)
        for c, m in (("#7f9a3a", "#a5b552"), ("#5f8a35", "#83a548"), ("#b09a48", "#c7b468"))
    ]
    for i in range(16):  # fields going by
        box((0, 6 + i * 3.2, -1.35), (90, 3.1, 0.1), green[i % 3])
    water("#6d8b8c", 13, 19, -1.27)
    for _ in range(46):
        ball(
            (rng.uniform(-24, 24), rng.uniform(30, 52), -0.6),
            rng.uniform(0.8, 2.0),
            paint(rng.choice(["#2f4f2a", "#3d6432", "#4d7a3c"])),
            (1.2, 1, 0.9),
        )
    palm((-3.0, 15, -1.4), 5.2, 0.6)
    palm((3.6, 21, -1.4), 6.4, -0.8)
    palm((5.6, 24, -1.4), 6.0, 0.5)
    ball((-9, 90, 6), 30, paint("#8fa3a6"), (1.6, 0.3, 0.3))
    blue, steel = paint("#3f6f86", 0.55, bump=0.06, scale=30), paint("#a9adad", 0.35, 0.9)
    for at, size in (
        ((-1.55, 0, 0.6), (1.2, 0.12, 4)),
        ((1.55, 0, 0.6), (1.2, 0.12, 4)),
        ((0, 0, -0.75), (1.9, 0.12, 1.3)),
        ((0, 0, 1.95), (1.9, 0.12, 1.2)),
    ):
        box(at, size, blue)
    for x in (-0.96, 0.96):
        box((x, -0.03, 0.62), (0.05, 0.16, 1.5), steel, soft=0.01)
    for z in (-0.12, 1.37):
        box((0, -0.03, z), (1.97, 0.18, 0.05), steel, soft=0.01)
    for k in range(5):
        cord([(-0.95, 0.03, 0.14 + 0.25 * k), (0.95, 0.03, 0.14 + 0.25 * k)], 0.014, steel)
    box((0, -0.42, -0.2), (1.3, 0.62, 0.035), paint("#8c5f3c", 0.4, bump=0.05), soft=0.01)
    turned(
        [(0.01, 0), (0.05, 0), (0.075, 0.17), (0.068, 0.17), (0.045, 0.02), (0.01, 0.02)],
        (0.3, -0.40, -0.18),
        paint("#b4583a", 0.7),
    )
    disc((0.3, -0.40, -0.04), 0.066, 0.01, paint("#a8713f", 0.15))
    box((-0.28, -0.42, -0.165), (0.34, 0.24, 0.035), paint("#c33d4e", 0.7), 0.3, soft=0.005)
    lamp((-6, 3, 7), (0, 0, 0), 0.03, 4.5, "#ffedca", "SUN")
    lamp((0, -2.6, 1.6), (0, 0, 0.3), 1.6, 60, "#ffe9cf")
    camera((0.1, -2.75, 0.75), (0, 0, 0.52), 40, (0.1, -0.3, 0.1), 4)


SCENES = {
    f.__name__: f
    for f in (hibiscus, rangoli, maggi, beach, sunset, kites, oldhouse, festival, carrom, train)
}


def main():
    ask = argparse.ArgumentParser()
    ask.add_argument("names", nargs="*")
    ask.add_argument("--draft", action="store_true")
    ask.add_argument("--out", type=Path, default=ROOT / "content" / "demo")
    want = ask.parse_args()
    want.out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        for name in want.names or SCENES:
            bpy.ops.wm.read_factory_settings(use_empty=True)
            scene = bpy.context.scene
            scene.render.engine = "CYCLES"
            scene.cycles.samples = 20 if want.draft else 96
            scene.cycles.use_denoising = True
            scene.cycles.max_bounces = 6
            scene.render.resolution_x, scene.render.resolution_y = (
                (360, 360) if want.draft else (960, 960)
            )
            scene.view_settings.view_transform = "AgX"
            scene.view_settings.look = "AgX - Punchy"
            scene.view_settings.exposure = 0.4
            SCENES[name]()
            scene.render.filepath = f"{tmp}/{name}.png"
            bpy.ops.render.render(write_still=True)
            with Image.open(scene.render.filepath) as image:
                image.convert("RGB").save(want.out / f"{name}.webp", "WEBP", quality=82, method=6)
            print("made", name, flush=True)


if __name__ == "__main__":
    main()
