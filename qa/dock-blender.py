"""Verify a static export against its live mesh manifest in Blender.

Run blender -b --factory-startup --python-exit-code 1 --python qa/dock-blender.py
For the reach truck, append -- 7500. An optional output directory after the
truck number locates both the GLB and its verification/NNNN-export.log.
"""
import hashlib
import json
from pathlib import Path
import sys

import bpy
import numpy as np


def grip_digest(detail):
    """Compare local geometry and switch pivots independently of their cab mounts."""
    digest = hashlib.sha256()
    for obj in sorted(detail.children_recursive, key=lambda o: o.name):
        digest.update(obj.name.encode('utf-8'))
        # Use authored local channels. Blender can derive matrix_local by
        # inverting a different dashboard transform for each installation.
        transform = (*obj.location, *obj.rotation_quaternion, *obj.scale)
        digest.update(np.asarray(transform, dtype='<f4').tobytes())
        if obj.type != 'MESH':
            continue
        mesh = obj.data
        for collection, attribute, size, dtype in (
            (mesh.vertices, 'co', 3, '<f4'),
            (mesh.loops, 'vertex_index', 1, '<i4'),
            (mesh.polygons, 'material_index', 1, '<i4'),
        ):
            values = np.empty(len(collection) * size, dtype=dtype)
            collection.foreach_get(attribute, values)
            digest.update(values.tobytes())
        for mat in mesh.materials:
            digest.update(np.asarray(mat.diffuse_color, dtype='<f4').tobytes())
    return digest.hexdigest()


def verify(model, directory):
    labels = {'4250': 'ReachWorks 4250-C40TT', '7500': 'ReachWorks 7500-R45TT'}
    glb = directory / f"ReachWorks-{model}.glb"
    exported = json.loads((directory / 'verification' / f"{model}-export.log").read_text(encoding='utf8'))
    assert exported['model'] == labels[model]
    assert glb.stat().st_size == exported['bytes']
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(glb.resolve()))
    bpy.context.view_layer.update()
    objects = bpy.context.scene.objects
    roots = [o for o in objects if not o.parent]
    assert len(roots) == 1 and roots[0].name == labels[model], [o.name for o in roots]
    assert roots[0].get('revision') == exported['revision']
    meshes = [o for o in objects if o.type == 'MESH']
    faces = sum(len(o.data.polygons) for o in meshes)
    print("Meshes, faces, images", len(meshes), faces, len(bpy.data.images))
    assert len(meshes) == exported['parts'] and faces == exported['triangles']
    for label in ('Left forged tine', 'Right forged tine', 'Travel', 'Lift',
                  'Tilt and shift', 'Extend', 'Retract', 'Horn'):
        assert label in objects, label
    detail = objects['Detail']
    grip_faces = sum(len(o.data.polygons) for o in detail.children_recursive if o.type == 'MESH')
    assert grip_faces == 219380, grip_faces
    print("Full-detail joystick", grip_faces, "triangles")
    print("Local grip SHA-256", grip_digest(detail))
    # Compute actual transformed vertices. A rotated local bounding box
    # would overstate the envelope of the steering and pantograph links.
    lo, hi = np.full(3, np.inf), np.full(3, -np.inf)
    for o in meshes:
        coords = np.empty(3 * len(o.data.vertices), dtype=np.float32)
        o.data.vertices.foreach_get('co', coords)
        matrix = np.asarray(o.matrix_world)
        world = coords.reshape((-1, 3)) @ matrix[:3, :3].T + matrix[:3, 3]
        lo, hi = np.minimum(lo, world.min(axis=0)), np.maximum(hi, world.max(axis=0))
    print("Blender world bounds in metres", lo.tolist(), hi.tolist())
    # Blender uses +Z up and +Y along the forks after glTF import.
    a, b = exported['bounds']
    bounds = np.array([lo, hi])
    live = [[a[0], -b[2], a[1]], [b[0], -a[2], b[1]]]
    assert np.allclose(bounds, live, atol=1e-5, rtol=0), (bounds, live)
    expected = {
        '4250': [[-.540, -.195, 0], [.540, 2.747, 2.235]],
        '7500': [[-.674, -.339, 0], [.674, 2.233, 3.322]],
    }
    assert np.allclose(bounds, expected[model], atol=.003, rtol=0), bounds
    print("PASS")


args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
verify(args[0] if args else '4250', Path(args[1]) if len(args) > 1 else Path.cwd())
