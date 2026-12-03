const fs=require('fs'); global.window={};
const dx=fs.readFileSync('/home/claude/senalizacion-app/dxf.js','utf8'); const m=/const ACI_RGB = '([0-9a-f]+)'/.exec(dx); window.ACI_RGB=m[1];
eval(fs.readFileSync('/home/claude/senalizacion-app/importar.js','utf8'));
const t0=Date.now(); const txt=fs.readFileSync(process.argv[2],'utf8');
const r=window.IMPORTAR_DXF.leer(txt,'x');
console.log('ms',Date.now()-t0,'filas',r.filas,'items',r.items.length,'desconocidas',r.desconocidas);
for(const i of r.items.slice(0,+process.argv[3]||60)) console.log(i.prog.padEnd(8),i.lado.padEnd(2),i.cod.padEnd(6),JSON.stringify(i.val||''),i.pic||'',i.est||'','|',i.med,'|',(i.ley||'').replace(/\n/g,'/'),'|',i.obs, i.lay?JSON.stringify(i.lay.dis.el.map(e=>e.txt||e.lbl)):'');
