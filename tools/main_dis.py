import sys; sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from rddis import follow, render
seen=follow(0x0801)
lines=render(seen, 0x0801, 0x0FFF)
print('\n'.join(lines[:120]))
print("total code bytes found:", len(seen))
