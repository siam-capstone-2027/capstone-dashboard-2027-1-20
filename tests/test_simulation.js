const fs=require('fs');const src=fs.readFileSync(__dirname+'/../js/simulation.js','utf8');let pass=0,fail=0;
function check(name,ok){console.log((ok?'PASS ':'FAIL ')+name);ok?pass++:fail++;}
check('fever preset sets high temperature',/name==='fever'\)setVitals\(104,96,39,80\)/.test(src));
check('temperature decision comes before heart rate decision',src.indexOf("'TEMP HIGH'")>-1&&src.indexOf("'TEMP HIGH'")<src.indexOf("'HEART RATE ATTENTION'"));
console.log(`\n${pass} passed, ${fail} failed`);process.exit(fail?1:0);
