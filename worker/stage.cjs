// Stage only the public research site in a dedicated Worker deployment.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const out=path.join(__dirname,'public');
fs.rmSync(out,{recursive:true,force:true});
fs.mkdirSync(path.join(out,'research','assets'),{recursive:true});
function copy(name){fs.copyFileSync(path.join(root,name),path.join(out,name));}
copy('logo.png');
for(const name of fs.readdirSync(path.join(root,'research'))){
 if(/^[\w-]+\.(?:html|css|js)$/.test(name))copy('research/'+name);
}
for(const name of fs.readdirSync(path.join(root,'research','assets'))){
 if(/^[\w-]+\.(?:webp|png|jpg|jpeg)$/.test(name))copy('research/assets/'+name);
}
