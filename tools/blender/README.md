# Blender asset pipeline (headless, `pip install bpy scikit-image scipy`)
- `gun.py <id> <outdir> 1536` rebuilds a weapon from `parts/<id>.json` (dumped from src/gunmodels.js) and bakes colour / ORM / normal maps.
- `char.py <decoded.glb> <out.glb> <seed> [nohead,nocloth]` sculpts head, hands, boots and folded cloth onto the existing skeleton.
- `arms.py` first-person arms (`winter` as 4th argument for gloves). `trees.py`, `fol.py` render foliage images.
- `dec.mjs` decodes a shipped GLB for Blender; `fin.mjs skin|gun new.glb original.glb out.glb <maxTex>` grafts new meshes onto the ORIGINAL skeleton + animations and compresses.

- `veh.py <opel|jeep|half|kubel> <out> <res>`: trucks and cars (uses tank.py helpers)
- `wreck.py x <out> <res>`: burnt Sherman
- `fit_heads.mjs <in.glb> <out.glb>`: fits soldiers' heads and helmets, run once on the pre-2.0 models
- `hats.py <pagri|brodie|slouch>`: turban, helmet, hat, hair and beards

- `horizon.py`, `horizon_pack.py`: distant landscape strips (light, haze, material, cover packed in RGBA)
- `leaf.py`, `tree.py`, `bark.py`: leafy boughs, grown oak and jungle trees with far views
- `building_detail.py <name> [t]`: corner stones, window surrounds, gutters. Run on the pre-2.1 buildings only
- `rubble.py`: rubble pile
- `../sky/`: C renderers for the 13 skies and the smoke frames
