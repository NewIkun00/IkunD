import {cp,mkdir,readFile,readdir,writeFile,stat,access} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {resolve,join,relative} from 'node:path'
import {execFileSync} from 'node:child_process'
import {parseArgs} from 'node:util'
const {values}=parseArgs({options:{out:{type:'string'},node:{type:'string'},postgres:{type:'string'},caddy:{type:'string'}}})
for(const key of ['out','node','postgres','caddy'])if(!values[key])throw Error('Required --'+key)
const root=resolve(import.meta.dirname,'../..'),out=resolve(values.out),server=join(out,'IkunD-Windows-Server'),oss=join(out,'IkunD-OSS-Static')
try{await access(out);throw Error('Output already exists; choose a new release directory')}catch(e){if(e.code!=='ENOENT')throw e}
await mkdir(server,{recursive:true});await mkdir(oss,{recursive:true})
const copy=(a,b)=>cp(a,b,{recursive:true})
for(const name of await readdir(join(root,'deploy/windows-server'))){if(name.endsWith('.ps1')||name.endsWith('.cmd')||['configure.mjs','serve.mjs','storage-check.mjs','mail-check.mjs','README.md','VALIDATION.md','oss-data-cors.example.json'].includes(name))await copy(join(root,'deploy/windows-server',name),join(server,name))}
await mkdir(join(server,'config'));await copy(join(root,'deploy/windows-server/template.toml'),join(server,'config/template.toml'))
await copy(join(root,'packages/cloud/dist-standalone'),join(server,'app/server'));await copy(join(root,'dist-cloud'),join(server,'app/site'))
// Maps and private build manifests are unnecessary for serving the release.
const removeMaps=async dir=>{for(const entry of await readdir(dir,{withFileTypes:true})){const p=join(dir,entry.name);if(entry.isDirectory())await removeMaps(p);else if(entry.name.endsWith('.map')){const {unlink}=await import('node:fs/promises');await unlink(p)}}};await removeMaps(join(server,'app/server'))
await copy(resolve(values.node),join(server,'tools/node'))
for(const part of ['bin','lib','share'])await copy(join(resolve(values.postgres),part),join(server,'tools/postgres/pgsql',part))
for(const name of await readdir(resolve(values.postgres)))if(/license/i.test(name))await copy(join(resolve(values.postgres),name),join(server,'tools/postgres/pgsql',name))
await copy(resolve(values.caddy),join(server,'tools/caddy'))
for(const name of ['LICENSE','NOTICE'])await copy(join(root,'packages/cloud',name),join(server,name))
await copy(join(root,'FIGMA_COMPATIBILITY_TEST_REPORT.md'),join(server,'FIGMA_COMPATIBILITY_TEST_REPORT.md'))
await copy(join(root,'COLLABORATION_TEST_REPORT.md'),join(server,'COLLABORATION_TEST_REPORT.md'))
for(const dir of ['assets','brand'])await copy(join(root,'dist-cloud',dir),join(oss,'upload',dir))
await copy(join(root,'deploy/windows-server/OSS-README.md'),join(oss,'README.md'))
const revision=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim()
const info={sourceCommit:revision,packagedAt:new Date().toISOString(),platform:'win32-x64',publicUrl:'https://ikundata.top:4096',node:'24.23.0',postgres:'17.12',caddy:'2.11.9',containsBusinessData:false,notes:'Includes deployment scripts added after sourceCommit; scripts are copied into this release. Actual OSS/SMTP credentials must be configured on the destination.'}
await writeFile(join(server,'release.json'),JSON.stringify(info,null,2));await writeFile(join(oss,'release.json'),JSON.stringify(info,null,2))
async function manifest(directory){const files=[];async function walk(dir){for(const entry of await readdir(dir,{withFileTypes:true})){const path=join(dir,entry.name);if(entry.isDirectory())await walk(path);else{const bytes=await readFile(path);files.push({path:relative(directory,path).replaceAll('\\','/'),bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')})}}}await walk(directory);files.sort((a,b)=>a.path.localeCompare(b.path));await writeFile(join(directory,'manifest.json'),JSON.stringify({release:info,files},null,2));return{files:files.length,bytes:files.reduce((n,f)=>n+f.bytes,0)}}
console.log(JSON.stringify({out,server:await manifest(server),oss:await manifest(oss)},null,2))
