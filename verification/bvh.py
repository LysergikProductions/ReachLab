import bpy,os,sys,json
from mathutils import Matrix,Vector
from mathutils.bvhtree import BVHTree
bpy.ops.wm.read_factory_settings(use_empty=True)
target=os.path.abspath(sys.argv[-1])
bpy.ops.import_scene.gltf(filepath=target)
def stored(name):
 g=bpy.data.objects[name]
 objects=[o for o in g.children_recursive if o.type=='MESH']
 points=[];faces=[]
 for o in objects:
  off=len(points)
  q=g.matrix_world.inverted()@o.matrix_world
  points+= [q@v.co for v in o.data.vertices]
  faces+=[tuple(off+i for i in p.vertices) for p in o.data.polygons]
 def tree(M):
  return BVHTree.FromPolygons([M@p for p in points],faces,all_triangles=True)
 return tree
# Current simulator groups contain subassemblies with mixed authoring units.
fixed=['7500 • battery, operator bay and overhead guard','7500 • standing platform','7500 • operator station']
moving=['Drive drag link','Caster drag link','Centre rocker','Traction gearbox','Sprung caster']
X={n:stored(n) for n in moving}
Y={n:stored(n)(bpy.data.objects[n].matrix_world) for n in fixed}
report={}
poses=json.load(open('poses.json'))
assert len(poses)==49
print('Steering poses',len(poses))
for pos in poses:
 a=pos['a'];parts=pos['groups']
 for n in moving:
  p,r=parts[n]
  M=Matrix.Translation(p)@Matrix.Rotation(r,4,'Z')
  M=M@Matrix.Diagonal((*bpy.data.objects[n].matrix_world.to_scale(),1))
  if abs(a)<1e-8:
   expected=bpy.data.objects[n].matrix_world
   assert max(abs(M[i][j]-expected[i][j]) for i in range(4) for j in range(4)) < 0.00001,n
  collider=X[n](M)
  for name,stat in Y.items():
   hits=collider.overlap(stat)
   if hits: report.setdefault(n+" / "+name,[]).append([round(a,4),len(hits)])
for tag,hits in report.items():print('Results',tag,len(hits),hits[::6])
print('Collisions',len(report))
assert not report, list(report)
print('PASS')
