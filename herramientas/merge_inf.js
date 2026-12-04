const fs=require('fs');const load=f=>{const window={};eval(fs.readFileSync(f,'utf8'));return window;};
const V=load('/home/claude/cat/inf_viejo.js'),N=load('/home/claude/cat/inf_nuevo.js');
const extra=V.INF_PLANTILLAS.filter(p=>p.fila>=100);const pal=N.INF_COLORES.slice();
const libExtra={};for(const p of extra)for(const e of p.el)if(e.t==='g'&&!N.INF_LIB[e.cod]&&V.INF_LIB[e.cod])libExtra[e.cod]=V.INF_LIB[e.cod];
const remap=d=>d.split('!').map(part=>{const c=V.INF_COLORES[part.charCodeAt(1)-48];let i=pal.indexOf(c);if(i<0){pal.push(c);i=pal.length-1;}return part[0]+String.fromCharCode(48+i)+part.slice(2);}).join('!');
for(const k in libExtra)libExtra[k]={...libExtra[k],d:remap(libExtra[k].d)};
const lib={...N.INF_LIB,...libExtra},pl=[...extra,...N.INF_PLANTILLAS];
// inicio y fin de jurisdicción nacional: el escudo (imagen pegada en el DXF) va abajo, antes de "MTOP - DNV"; todo centrado
for(const p of pl){const ts=p.el.filter(e=>e.t==='txt');if(!ts.length||!/^(COMIENZA|TERMINA)$/.test(ts[0].txt))continue;
  p.el=p.el.filter(e=>e.cod!=='ESCUDO');
  ts.forEach(t=>{t.x=0;});
  const m=ts.find(t=>/MTOP/.test(t.txt));
  if(m){const lw=0.39*0.89,gap=0.1,tw=m.txt.length*0.55*m.h,W=lw+gap+tw;m.x=+(W/2-tw/2).toFixed(3);p.el.push({t:'g',cod:'ESCUDO',x:+(-W/2+lw/2).toFixed(3),y:+(m.y-0.01).toFixed(3),tam:0.39});}
}
// "A RUTA  23" con el rutero al lado: el número va dentro del rutero (si no, el texto se sale de la señal)
for(const p of pl){
  const ru=p.el.find(e=>e.t==='g'&&lib[e.cod]&&lib[e.cod].tipo==='rutero');
  for(const t of p.el.filter(e=>e.t==='txt')){
    const m=/^(.*?\S)\s{2,}(\d{1,3})\s*$/.exec(t.txt); if(!m)continue;
    const g=p.el.find(e=>e.t==='g'&&!e.lbl&&e.x>t.x&&Math.abs(e.y-t.y)<0.15&&e.x-t.x<0.5);
    if(!g)continue;
    const L=lib[g.cod],R=ru&&lib[ru.cod];
    if(L.tipo!=='rutero'){ if(!R||!L.h||Math.abs(L.w/L.h-R.w/R.h)>0.2)continue; g.cod=ru.cod; }
    g.lbl=m[2]; const quita=t.txt.length-m[1].length; t.txt=m[1]; t.x=+Math.min(t.x-quita*t.h*0.3, g.x-g.tam/2-0.05-t.txt.length*t.h*0.3).toFixed(3);
    console.log('rutero',p.nom,t.txt,g.lbl);
  }
}
fs.writeFileSync('/home/claude/senalizacion-app/inf.js','// Catálogo de señales informativas: elementos y plantillas (generado desde el DXF del usuario, catalogo_informativas.dxf 4/12)\nwindow.INF_COLORES='+JSON.stringify(pal)+';\nwindow.INF_LIB='+JSON.stringify(lib)+';\nwindow.INF_PLANTILLAS='+JSON.stringify(pl)+';\n');
console.log('lib',Object.keys(lib).length,'plantillas',pl.length);
