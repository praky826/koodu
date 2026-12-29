"""Photographs the plants of `grow.py` with Blender's Cycles, on a transparent ground.

    uv run --no-project --python 3.13 --with bpy==5.3.1 --with pillow --with numpy \\
        python tools/plants/render.py [species ...] [--only stage-4] [--draft] [--out DIR]

Pictures already made are kept, so it can be stopped and started. `manifest.json` lists only
files that exist. Same camera, light and scale for every picture, so frames line up.
"""

import argparse
import json
import math
import sys
import tempfile
from pathlib import Path

import bpy
import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent))
import grow  # noqa: E402

POT = ("pot", "soil")
VERSION = 7
STAGE_DAYS = (1, 2, 7, 15, 30)  # the same as in server/koodu/tulsi.py
SIZE = (720, 900)
MINI = (240, 300)
QUIET, DRYNESS = ("quiet", "sleeping", "long"), (0.50, 0.78, 1.0)
OUT = Path(__file__).resolve().parents[2] / "web" / "public" / "plants"


def missed(g):
    """How dry on the 30 days after one missed day, and after two or more. The few leaves of
    a young plant need more of it to be seen."""
    return {"quiet": 1.0 + 0.55 * min(1.0, max(0.0, (0.75 - g) / 0.40)), "long": 1.6}


def frames(species=None):
    """name -> (what it is, stage, index, growth, signature, wind, dryness)"""
    out = {}
    # A flourishing plant already wears its signature. The prayer plant keeps its leaves
    # open to show their pattern, and lifts them at the milestone.
    full = 0.22 if species == "prayer" else 0.62
    s = grow.STAGES
    for n, g in enumerate(s):
        out[f"stage-{n}"] = ("stage", n, 0, g, full if n == 4 else 0.0, None)
    for n in (3, 4):
        for i in range(3):
            out[f"idle-{n}/frame-0{i + 1}"] = (
                "idle",
                n,
                i,
                s[n],
                full if n == 4 else 0.0,
                (i - 1) * 1.35,
            )
    for n in range(4):
        for i in range(2):
            k = (i + 1) / 3
            sig = full * k * k if n == 3 else 0.0
            out[f"grow-{n}/frame-0{i + 1}"] = (
                "grow",
                n,
                i,
                s[n] + (s[n + 1] - s[n]) * k,
                sig,
                None,
            )
    for i, sig in enumerate((0.75, 0.88, 1.0)):
        out[f"milestone/frame-0{i + 1}"] = ("milestone", 4, i, 1.0, sig, None)
    for n, sig in ((2, 0.5), (3, 0.6)):  # a group that came together this week, before full size
        out[f"bloom-{n}"] = ("bloom", n, 0, s[n], sig, None)
    # A quiet courtyard: the same plant at the same size, with some of its leaves drying.
    for n in range(1, 5):
        for i, dry in enumerate(DRYNESS):
            name = f"dry-{n}/{QUIET[i]}"
            out[name] = ("dry", n, i, s[n], full if n == 4 else 0.0, None, dry)
    for i, g in enumerate(grow.DAYS[species or "tulsi"]):  # one picture for each of the 30 days
        day = i + 1
        stage = sum(day >= first for first in STAGE_DAYS) - 1
        own = grow.signature(species, g)
        out[f"day-{day:02}"] = ("day", stage, day, g, own, None)
        if 7 <= day < 30:  # the same day, in a week when the group came together
            sig = 0.5 + 0.1 * (day - 7) / 22
            out[f"bloom-day-{day:02}"] = ("bloom-day", stage, day, g, sig, None)
        for level, dry in missed(g).items():  # and when days were missed
            if day > 1:
                out[f"{level}-day-{day:02}"] = ("dry-day", stage, day, g, own, None, dry)
    return {name: (*shot, 0.0)[:7] for name, shot in out.items()}


def material(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    nodes.clear()
    end = nodes.new("ShaderNodeOutputMaterial")
    skin = nodes.new("ShaderNodeBsdfPrincipled")
    colour = nodes.new("ShaderNodeVertexColor")
    colour.layer_name = "Col"
    links.new(colour.outputs[0], skin.inputs["Base Color"])
    rough = {
        "leaf": 0.48,
        "gloss": 0.27,
        "stem": 0.6,
        "petal": 0.5,
        "pot": 0.62,
        "soil": 0.95,
        "wood": 0.5,
    }
    skin.inputs["Roughness"].default_value = rough[name]
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = {
        "leaf": 60,
        "gloss": 22,
        "soil": 50,
        "pot": 45,
        "wood": 30,
    }.get(name, 40)
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = {
        "pot": 0.12,
        "soil": 0.8,
        "leaf": 0.12,
        "gloss": 0.04,
    }.get(name, 0.08)
    bump.inputs["Distance"].default_value = 0.01
    links.new(noise.outputs[0], bump.inputs["Height"])
    links.new(bump.outputs[0], skin.inputs["Normal"])
    if name == "pot":  # bare clay is rough and grainy, glaze is smooth and shines
        for socket, clay, glaze in (
            (skin.inputs["Roughness"], 0.92, 0.34),
            (skin.inputs["Coat Weight"], 0.0, 0.6),
            (bump.inputs["Strength"], 0.55, 0.05),
        ):
            between = nodes.new("ShaderNodeMapRange")
            between.inputs["To Min"].default_value = clay
            between.inputs["To Max"].default_value = glaze
            links.new(colour.outputs["Alpha"], between.inputs["Value"])
            links.new(between.outputs[0], socket)
        skin.inputs["Coat Roughness"].default_value = 0.16
        noise.inputs["Scale"].default_value = 110
        noise.inputs["Detail"].default_value = 6
    if name in ("leaf", "gloss", "petal"):  # light comes through a leaf
        through = nodes.new("ShaderNodeBsdfTranslucent")
        bright = nodes.new("ShaderNodeMix")
        bright.data_type = "RGBA"
        bright.blend_type = "MULTIPLY"
        bright.inputs[0].default_value = 1
        links.new(colour.outputs[0], bright.inputs[6])
        bright.inputs[7].default_value = (
            (1.5, 1.6, 0.8, 1) if name != "petal" else (1.6, 1.1, 1.1, 1)
        )
        links.new(bright.outputs[2], through.inputs["Color"])
        both = nodes.new("ShaderNodeMixShader")
        both.inputs[0].default_value = {"leaf": 0.30, "gloss": 0.16, "petal": 0.35}[name]
        links.new(skin.outputs[0], both.inputs[1])
        links.new(through.outputs[0], both.inputs[2])
        links.new(both.outputs[0], end.inputs[0])
    else:
        links.new(skin.outputs[0], end.inputs[0])
    return m


def studio(draft):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 24 if draft else 48
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.03
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.render.film_transparent = True
    scene.render.resolution_x, scene.render.resolution_y = (360, 450) if draft else SIZE
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "AgX"
    for look in ("AgX - Punchy", "Punchy"):
        try:
            scene.view_settings.look = look
            break
        except TypeError:
            continue
    scene.view_settings.exposure = 0.75

    world = bpy.data.worlds.new("sky")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.42, 0.60, 0.50, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.42
    scene.world = world

    def lamp(at, aim, size, watts, colour):
        light = bpy.data.lights.new("l", "AREA")
        light.size, light.energy, light.color = size, watts, colour
        thing = bpy.data.objects.new("l", light)
        thing.location = at
        from mathutils import Vector

        thing.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(thing)

    lamp((-2.6, -2.6, 4.2), (0, 0, 1.2), 1.6, 330, (1.0, 0.93, 0.80))  # late sun, from the left
    lamp((2.6, 2.4, 3.2), (0, 0, 1.3), 1.4, 260, (0.75, 1.0, 0.72))  # through the trees behind
    lamp((2.4, -3.4, 1.4), (0, 0, 0.9), 2.6, 55, (0.85, 0.95, 1.0))

    cam = bpy.data.cameras.new("cam")
    cam.lens, cam.sensor_width, cam.sensor_fit = 85, 36, "VERTICAL"
    cam.sensor_height = 36
    eye = bpy.data.objects.new("cam", cam)
    # Everything between the feet of the stool (0) and the highest leaf (2.6) is in the picture.
    distance, tilt = 6.95, math.radians(9)
    eye.location = (0, -distance * math.cos(tilt), 1.235 + distance * math.sin(tilt))
    eye.rotation_euler = (math.pi / 2 - tilt, 0, 0)
    scene.collection.objects.link(eye)
    scene.camera = eye
    return scene, {
        name: material(name) for name in ("leaf", "gloss", "stem", "petal", "pot", "soil", "wood")
    }


def place(scene, materials, parts):
    made = []
    for name, part in parts.items():
        if not part.n:
            continue
        points, faces, colours = (
            np.concatenate(part.v),
            np.concatenate(part.f),
            np.concatenate(part.c),
        )
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(points.tolist(), [], faces.tolist())
        layer = mesh.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
        layer.data.foreach_set(
            "color",
            np.concatenate([np.clip(colours, 0, 1), np.ones((len(points), 1))], 1)[:, :4]
            .astype(np.float32)
            .ravel(),
        )
        mesh.polygons.foreach_set("use_smooth", np.ones(len(faces), bool))
        mesh.update()
        mesh.materials.append(materials[name])
        thing = bpy.data.objects.new(name, mesh)
        scene.collection.objects.link(thing)
        made.append((thing, mesh))
    return made


def aim(scene):
    """Draws only the part where the leaves are: a quick look finds it."""
    cycles = scene.cycles
    before = cycles.samples, cycles.use_denoising
    cycles.samples, cycles.use_denoising = 2, False
    bpy.ops.render.render(write_still=True)
    cycles.samples, cycles.use_denoising = before
    with Image.open(scene.render.filepath) as image:
        (wide, high), (x0, y0, x1, y1) = image.size, image.getchannel("A").getbbox()
    to = scene.render
    to.use_border, to.use_crop_to_border = True, False
    to.border_min_x, to.border_max_x = max(0, x0 - 8) / wide, min(wide, x1 + 8) / wide
    to.border_min_y, to.border_max_y = 1 - min(high, y1 + 8) / high, 1 - max(0, y0 - 8) / high


def shoot(scene) -> Image.Image:
    """Draws only the part of the picture where there is something."""
    scene.render.use_border = False
    aim(scene)
    bpy.ops.render.render(write_still=True)
    with Image.open(scene.render.filepath) as image:
        return image.convert("RGBA")


def tidy(leaves, vessel):
    """Takes away the tips of leaves that went through the wall of the pot and came out on its
    front: small pieces on the pot that hang on to nothing above its rim."""
    pixels = np.array(leaves)
    there = pixels[..., 3] > 12
    high, wide = there.shape
    y, x = np.mgrid[:high, :wide]
    # The front edge of the rim, in a picture of 720 by 900.
    rim = 545 + 21 * np.sqrt(np.clip(1 - ((x * 720 / wide - 360) / 137) ** 2, 0, 1))
    held = there & (y * 900 / high < rim)
    count = -1
    while count != (count := int(held.sum())):
        for _ in range(8):
            near = np.pad(held, 1)
            near = near[:-2] | near[1:-1] | near[2:]
            held = (near[:, :-2] | near[:, 1:-1] | near[:, 2:]) & there
    loose, pot = there & ~held, np.asarray(vessel)[..., 3] > 128
    left = set(zip(*(axis.tolist() for axis in np.nonzero(loose)), strict=True))
    if not left:
        return leaves
    gone = np.zeros_like(there)
    while left:
        piece = [left.pop()]
        for i, j in piece:
            for spot in ((i + p, j + q) for p in (-1, 0, 1) for q in (-1, 0, 1)):
                if spot in left:
                    left.remove(spot)
                    piece.append(spot)
        at = tuple(np.array(piece).T)
        if len(piece) < 1500 * wide / 720 * high / 900 and pot[at].any():
            gone[at] = True
    if not gone.any():
        return leaves
    soft = np.pad(gone, 2)  # with the faint edge around them
    for axis in (0, 1):
        soft = soft | np.roll(soft, 1, axis) | np.roll(soft, -1, axis)
    pixels[soft[2:-2, 2:-2] & (gone | ~there)] = 0
    return Image.fromarray(pixels, "RGBA")


def in_layers(shot):
    """The pictures the app moves: every day but the seed, and the milestone."""
    return shot != "day-01" and ("day-" in shot or shot.startswith("milestone"))


def save(image, file, quality=86):
    file.parent.mkdir(parents=True, exist_ok=True)
    image.save(file, "WEBP", quality=quality, method=4)


def main():
    ask = argparse.ArgumentParser()
    ask.add_argument("species", nargs="*", default=[])
    ask.add_argument("--only", nargs="*")
    ask.add_argument("--again", action="store_true", help="also those already made")
    ask.add_argument("--threads", type=int, help="to run a few plants side by side")
    ask.add_argument("--samples", type=int, help="fewer is faster and a little softer")
    ask.add_argument("--draft", action="store_true")
    ask.add_argument("--out", type=Path, default=OUT)
    want = ask.parse_args()
    scene, materials = studio(want.draft)
    if want.samples:
        scene.cycles.samples = want.samples
    if want.threads:
        scene.render.threads_mode, scene.render.threads = "FIXED", want.threads
    # One pot for every plant: it stays where it is while the plants come and go.
    shared = [thing for thing, _ in place(scene, materials, grow.shared_pot())]
    with tempfile.TemporaryDirectory() as tmp:
        scene.render.filepath = f"{tmp}/shot.png"
        for name in want.species or grow.SPECIES:
            home = want.out / name
            for shot, (_, _, _, g, sig, wind, dry) in frames(name).items():
                file = home / f"{shot}.webp"
                if (want.only and shot not in want.only) or (
                    file.exists() and not want.draft and not want.again
                ):
                    continue
                parts = grow.make(name, g, sig, wind, dry)
                made = place(scene, materials, {k: v for k, v in parts.items() if k not in POT})
                if in_layers(shot):
                    # The pot hides what is behind it, and is not seen itself. It still gives light.
                    for thing in shared:
                        thing.is_holdout = True
                    leaves = shoot(scene)
                    for thing in shared:
                        thing.is_holdout = False
                    if dry:  # the pot of the same day, which does not change when the plant dries
                        with Image.open(home / "pot" / f"{shot.split('-', 1)[1]}.webp") as image:
                            vessel = image.convert("RGBA")
                    else:  # the pot with the shadow of the leaves on it, and no leaves
                        for thing, _ in made:
                            thing.visible_camera = False
                        vessel = shoot(scene)
                        save(vessel, home / "pot" / f"{shot}.webp")
                    leaves = tidy(leaves, vessel)
                    save(leaves, home / "plant" / f"{shot}.webp")
                    image = Image.alpha_composite(vessel, leaves)
                else:
                    image = shoot(scene)
                for thing, mesh in made:
                    bpy.data.objects.remove(thing)
                    bpy.data.meshes.remove(mesh)
                if "/" not in shot or shot.startswith("dry"):
                    save(image.resize(MINI, Image.LANCZOS), home / "mini" / f"{shot}.webp", 84)
                save(image, file)
                print(name, shot, flush=True)
    if not want.draft:
        manifest(want.out)


def manifest(out: Path):
    """Only what is really there."""
    assets = []
    for species in grow.SPECIES:
        for shot, (kind, stage, index, *_rest) in frames().items():
            for folder, size in (("", SIZE), ("mini/", MINI)):
                file = out / species / f"{folder}{shot}.webp"
                if file.exists():
                    assets.append(
                        {
                            "species": species,
                            "stage": stage,
                            "type": kind if not folder else f"mini-{kind}",
                            "frame": index,
                            "file": f"plants/{species}/{folder}{shot}.webp",
                            "width": size[0],
                            "height": size[1],
                            "version": VERSION,
                        }
                    )
    (out / "manifest.json").write_text(
        json.dumps({"version": VERSION, "assets": assets}, indent=1) + "\n"
    )
    print(len(assets), "assets")


if __name__ == "__main__":
    main()
