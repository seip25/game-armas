# Regenera los 5 enemigos y los exporta a models/enemies. Pegar en el editor de texto de Blender y ejecutar.
exec(open(r'C:/Users/Seip/Documents/GitHub/game-armas/tools/blender/run.py').read())
OUT = r'C:/Users/Seip/Documents/GitHub/game-armas/models/enemies/'
for i, n in enumerate(('zombie', 'vampire', 'robot', 'spider', 'bat')):
    m = go(n, i * 2.0)
    sculpt.export(m, OUT + n + '.glb')
    mod = sys.modules[n]; sculpt.paint(m, mod.PAL, mod.STAIN)
