const fs=require('fs');
const s=fs.readFileSync('js/simulation.js','utf8');
const a=fs.readFileSync('js/app.js','utf8');const h=fs.readFileSync('index.html','utf8');
let p=0,f=0;
function ok(c,n){if(c){p++;console.log('PASS '+n);}else{f++;console.log('FAIL '+n);}}
ok(s.indexOf('TEMP HIGH')<s.indexOf('HEART RATE ATTENTION'),'temperature priority above heart rate');
ok(h.includes('data-sim-preset="fever"')&&h.includes('data-sim-preset="templow"')&&h.includes('data-sim-preset="hr"')&&h.includes('data-sim-preset="battery"'),'presets present');
console.log(p+' passed, '+f+' failed');
process.exit(f?1:0);
