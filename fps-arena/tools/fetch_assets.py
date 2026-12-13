#!/usr/bin/env python3
"""Downloads the CC0 photo-scanned assets the game uses (Poly Haven) plus the animated soldier
(three.js example model) and converts them for the web (WebP textures, size limits).
Output: public/assets/...  Run once: python3 tools/fetch_assets.py"""
import io, json, os, sys, urllib.request
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets')
API = 'https://api.polyhaven.com/files/'

# world surface textures: game material -> Poly Haven texture id
TEXTURES = sorted(set([
    'concrete_wall_005', 'concrete_wall_004', 'concrete_floor_worn_001', 'concrete_floor_02', 'asphalt_02', 'concrete_pavement',
    'painted_plaster_wall', 'brick_wall_02', 'brick_wall_006', 'plastered_wall_04', 'white_plaster_rough_01', 'blue_plaster_weathered',
    'yellow_plaster', 'wood_planks', 'dark_wooden_planks', 'raw_plank_wall', 'old_planks_02', 'metal_plate', 'metal_plate_02',
    'corrugated_iron', 'corrugated_iron_02', 'coast_sand_01', 'clay_plaster', 'rock_face', 'large_grey_tiles', 'sparse_grass',
    'grass_ground', 'tarred_gravel', 'rusty_metal_02', 'denim_fabric',
]))
# props / decoration / weapons
MODELS = {
    'Barrel_01': 1024, 'Barrel_02': 1024, 'cardboard_box_01': 1024, 'wooden_crate_02': 1024, 'wooden_military_crate': 1024,
    'metal_trash_can': 1024, 'old_tyre': 512, 'metal_jerrycan': 512, 'propane_tank': 512, 'plastic_crate_01': 512, 'trashbag': 512,
    'concrete_road_barrier': 1024, 'fire_hydrant': 512, 'street_lamp_01': 512, 'utility_box_01': 512, 'shrub_02': 512,
    'namaqualand_boulder_02': 1024, 'ammo_box': 512, 'bolt_action_rifle_7_62': 1024, 'service_pistol': 1024, 'metal_toolbox': 512,
    # buildings and vehicles
    'modular_urban_apartments_facade': 1024, 'modular_factory_facade': 1024, 'covered_car': 1024,
}

def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'arena-asset-fetch/1.0'})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()

def save_webp(data, path, size, q=82, lossless=False):
    im = Image.open(io.BytesIO(data))
    im = im.convert('L' if path.endswith('_h.webp') else 'RGB')
    if max(im.size) > size: im = im.resize((size, size * im.size[1] // im.size[0]), Image.LANCZOS)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path, 'WEBP', quality=q, method=5)

def fetch_texture(tid):
    out = os.path.join(ROOT, 'tex')
    f = None
    maps = {'d': ('Diffuse', 1024, 80), 'n': ('nor_gl', 1024, 88), 'r': ('Rough', 512, 80), 'h': ('Displacement', 512, 85)}
    for k, (name, size, q) in maps.items():
        if os.path.exists(os.path.join(out, f'{tid}_{k}.webp')): continue
        if f is None: f = json.loads(get(API + tid))
        src = f[name]['1k']['jpg']['url']
        save_webp(get(src), os.path.join(out, f'{tid}_{k}.webp'), size, q)
    print('tex', tid)

def fetch_model(mid, tsize):
    out = os.path.join(ROOT, 'models', mid)
    if os.path.exists(os.path.join(out, mid + '.gltf')): return
    f = json.loads(get(API + mid))
    g = f['gltf']['1k']['gltf']
    gl = json.loads(get(g['url']))
    os.makedirs(out, exist_ok=True)
    for rel, info in g['include'].items():
        data = get(info['url'])
        if rel.endswith('.jpg') or rel.endswith('.png'):
            name = os.path.splitext(rel)[0] + '.webp'
            save_webp(data, os.path.join(out, name), tsize, 88 if '_nor' in rel else 80)
        else:
            p = os.path.join(out, rel); os.makedirs(os.path.dirname(p), exist_ok=True)
            open(p, 'wb').write(data)
    for im in gl.get('images', []):
        if 'uri' in im:
            im['uri'] = os.path.splitext(im['uri'])[0] + '.webp'
            im['mimeType'] = 'image/webp'
    json.dump(gl, open(os.path.join(out, mid + '.gltf'), 'w'))
    print('model', mid)

def recolor_soldier():
    # re-paint the sci-fi beige armour of the three.js example soldier in muted military colours (per team)
    import numpy as np, struct
    src = os.path.join(ROOT, 'models', 'soldier.glb')
    if os.path.exists(os.path.join(ROOT, 'models', 'soldier_b.webp')): return
    b = open(src, 'rb').read(); l = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + l]); bin0 = 20 + l + 8
    bv = j['bufferViews'][j['images'][1]['bufferView']]
    im = np.asarray(Image.open(io.BytesIO(b[bin0 + bv.get('byteOffset', 0):bin0 + bv.get('byteOffset', 0) + bv['byteLength']])).convert('RGB')).astype(np.float32) / 255
    r, g, bl = im[..., 0], im[..., 1], im[..., 2]
    mx = im.max(-1); mn = im.min(-1); s = (mx - mn) / (mx + 1e-5); d = mx - mn + 1e-5
    h = np.where(mx == r, ((g - bl) / d) % 6, np.where(mx == g, (bl - r) / d + 2, (r - g) / d + 4)) * 60
    beige = (h > 15) & (h < 50) & (s > 0.15) & (s < 0.65) & (mx > 0.35)
    red = ((h < 15) | (h > 340)) & (s > 0.45) & (mx > 0.25)
    lum = 0.3 * r + 0.59 * g + 0.11 * bl; ref = np.median(lum[beige])
    rng = np.random.default_rng(1)
    noise = np.asarray(Image.fromarray((rng.random((64, 64)) * 255).astype(np.uint8)).resize(im.shape[:2][::-1], Image.BICUBIC)).astype(np.float32) / 255
    for name, col in [('a', (0x55, 0x5e, 0x48)), ('b', (0x80, 0x6e, 0x55))]:
        c = np.array(col, np.float32) / 255
        shade = np.where(red[..., None], np.clip(lum * 1.6 / ref, 0.4, 1.1)[..., None], np.clip(lum / ref, 0.25, 1.35)[..., None])
        out = np.where((beige | red)[..., None], c * shade * (0.85 + 0.3 * noise)[..., None], im)
        g2 = (0.3 * out[..., 0] + 0.59 * out[..., 1] + 0.11 * out[..., 2])[..., None]
        out = g2 + (out - g2) * 0.8
        Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).save(os.path.join(ROOT, 'models', f'soldier_{name}.webp'), quality=88)

if __name__ == '__main__':
    for t in TEXTURES: fetch_texture(t)
    for m, s in MODELS.items(): fetch_model(m, s)
    sol = os.path.join(ROOT, 'models', 'soldier.glb')
    if not os.path.exists(sol):
        open(sol, 'wb').write(get('https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/Soldier.glb'))
        print('soldier')
    recolor_soldier()
