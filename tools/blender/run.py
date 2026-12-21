import sys, importlib, time
D = r'C:/Users/Seip/Documents/GitHub/game-armas/tools/blender'
if D not in sys.path: sys.path.insert(0, D)
sys.dont_write_bytecode = True
import sculpt; importlib.reload(sculpt)
def go(name, x):
    t = time.time(); mod = importlib.import_module(name); mod = importlib.reload(mod)
    m = mod.make(); m.ao(); m.build(x); sculpt.paint(m, mod.PAL, mod.STAIN); sculpt.stage(); m.stats(); print(round(time.time() - t, 1), 's'); return m
