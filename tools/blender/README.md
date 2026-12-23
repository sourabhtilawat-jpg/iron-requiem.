# Blender asset pipeline (headless, `pip install bpy scikit-image scipy`)
- `gun.py <id> <outdir> 1536` rebuilds a weapon from `parts/<id>.json` (dumped from src/gunmodels.js) and bakes colour / ORM / normal maps.
- `char.py <decoded.glb> <out.glb> <seed> [nohead,nocloth]` sculpts head, hands, boots and folded cloth onto the existing skeleton.
- `arms.py` first-person arms (`winter` as 4th argument for gloves). `trees.py`, `fol.py` render foliage images.
- `dec.mjs` decodes a shipped GLB for Blender; `fin.mjs skin|gun new.glb original.glb out.glb <maxTex>` grafts new meshes onto the ORIGINAL skeleton + animations and compresses.
