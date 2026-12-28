// The shared palette and the winter pieces. Build with pxl: node <pxl>/bin/pxl.js build art/santa.px.js --out art/out
pal({ k:"#0a0d1f", n:"#0b1230", N:"#131c46", m:"#1f285c", M:"#353b7c", V:"#5a4a8c",
 a:"#0b1c3a", b:"#112c54", c:"#1a416e", d:"#2d6791", e:"#74b8cc",
 w:"#f2f6ff", s:"#b9c8e8", S:"#7f93c4", z:"#4a5a92",
 p:"#0e2530", P:"#17403d", q:"#2c674e", Q:"#4c9160",
 o:"#26161f", O:"#48292b", t:"#734332", T:"#a3683f", u:"#d29a58",
 y:"#ffe08a", Y:"#ffab3d", r:"#dd4650", R:"#8f2740", f:"#f4c7a0", F:"#c98a68",
 "1":"#ff5f7a","2":"#ffd76a","3":"#6fe3ff","4":"#b98cff", g:"#6a7391", G:"#3b4262", h:"#e8f0c0" })
ramps("nNmMV","abcde","zSsw","pPqQ","oOtTu","RrY")

sprite("pine", { w:26, h:42 }, (c)=>{
  c.rect(12,36,3,6,"O")
  for (const [y,h,r] of [[0,12,5],[8,14,8],[17,20,12]]) {
    c.poly([13.5,y,13.5+r,y+h,13.5-r,y+h],"P"); c.poly([13.5,y,13.5+r*0.2,y+h,13.5-r,y+h],"q")
    c.poly([13.5,y,13.5-r*0.35,y+h*0.45,13.5+r*0.25,y+h*0.4],"w")
    for(let i=-r;i<r;i+=3){ c.px(13+i,y+h-1,"s"); c.px(14+i,y+h-1,"w") }
  }})
sprite("xtree", { w:34, h:54 }, (c)=>{
  c.rect(15,47,4,6,"t"); c.rect(17,47,2,6,"O")
  for (const [y,h,r] of [[5,14,7],[13,18,11],[24,24,16]]) {
    c.poly([17,y,17+r,y+h,17-r,y+h],"P"); c.poly([17,y,17+r*0.25,y+h,17-r,y+h],"q")
    for(let i=-r+1;i<r-1;i+=4){ c.px(17+i,y+h-1,"Q"); c.px(18+i,y+h,"P") }
  }
  const g=[["1",13,15],["2",19,17],["3",12,22],["1",20,25],["4",15,28],["2",9,33],["3",23,32],["1",17,37],["2",26,41],["4",7,43],["3",14,44],["1",22,45]]
  for(const [k,x,y] of g){ c.rect(x,y,2,2,k); c.px(x,y,"w") }
  c.rect(16,0,2,7,"y"); c.rect(13,2,8,2,"y"); c.px(15,5,"Y"); c.px(18,5,"Y"); c.px(16,2,"w") })
sprite("gift", { outline:"k" }, `
..yy.yy..
...yyy...
rrrryrrrr
RRRRYRRRR
rrrryrrrr
rrrryrrrr
RrrryrrrR
RRRRYRRRR`)
sprite("gift2", { base:"gift", swap:{ r:"d", R:"c", y:"w", Y:"s" } })
sprite("cabin", { w:74, h:58 }, (c)=>{
  c.rect(8,26,56,30,"t")
  for(let y=26;y<56;y+=5){ c.hline(8,y+4,56,"O"); c.hline(8,y,56,"T"); }
  for(let y=26;y<56;y+=10){ c.rect(6,y,3,4,"u"); c.rect(63,y,3,4,"T"); c.px(7,y+1,"O"); c.px(64,y+1,"O") }
  c.rect(50,4,8,14,"g"); c.rect(55,4,3,14,"G"); c.rect(49,2,10,3,"w")
  c.poly([36,4,74,28,68,30,4,30,-2,28],"o")
  c.poly([36,2,73,25,66,28,36,9,6,28,-1,25],"w"); c.poly([36,7,66,26,66,28,36,10,6,28,6,26],"s")
  for(let x=4;x<70;x+=6) c.vline(x,28,x%4?3:2,"w")
  c.rect(14,35,14,12,"o"); c.rect(15,36,12,10,"Y"); c.rect(16,37,10,7,"y"); c.vline(21,36,10,"o"); c.hline(15,41,12,"o"); c.rect(13,47,16,2,"w")
  c.rect(40,34,13,22,"o"); c.rect(41,35,11,21,"R"); c.vline(46,35,21,"o"); c.px(50,46,"y")
  c.ring(46,40,3,"q"); c.px(46,43,"r")
  for(let i=0;i<9;i++) c.rect(9+i*6,31+(i%2),1,2,"1234"[i%4]) })

