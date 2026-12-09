import {readFile,writeFile,access} from 'node:fs/promises'
import {randomBytes} from 'node:crypto'
const root=new URL('./',import.meta.url),read=p=>readFile(new URL(p,root),'utf8'),write=(p,t)=>writeFile(new URL(p,root),t)
const input=JSON.parse(await read('run/configure-input.json'))
for(const k of ['publicUrl','endpoint']){const u=new URL(input[k]);if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.search||u.hash||u.pathname!=='/')throw Error('Expected origin URL: '+k);input[k]=u.origin}
if(!input.preview&&(!input.publicUrl.startsWith('https://')||!input.endpoint.startsWith('https://')))throw Error('Production URLs must use HTTPS')
if(!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(input.bucket))throw Error('Invalid OSS bucket name')
if(input.assetsHost&&!/^[a-z0-9.-]+(?::[0-9]+)?$/i.test(input.assetsHost))throw Error('Assets host must be hostname only')
const path=new URL('secrets/credentials.json',root)
try{await access(path)}catch{throw Error('Missing private credentials file')}
const credentials=JSON.parse(await readFile(path,'utf8'))
if(!credentials.accessKey||!credentials.secretKey)throw Error('OSS credentials are required')
if(!input.preview&&input.smtpHost&&(!credentials.smtpUser||!credentials.smtpPassword))throw Error('SMTP credentials are required for production')
let secrets
try{secrets=JSON.parse(await read('secrets/service-secrets.json'))}catch(e){if(e.code!=='ENOENT')throw e;secrets={databasePassword:randomBytes(32).toString('hex'),authSecret:randomBytes(32).toString('hex')}}
Object.assign(secrets,{s3AccessKey:credentials.accessKey,s3Secret:credentials.secretKey,smtpUser:credentials.smtpUser||'',smtpPassword:credentials.smtpPassword||''})
await write('secrets/service-secrets.json',JSON.stringify(secrets,null,2));await write('secrets/postgres.password',secrets.databasePassword+'\n')
let config=(await read('config/template.toml')).replace(/\r\n/g,'\n')
config=config.replace('http://127.0.0.1:18787',input.publicUrl).replace(/^trusted_origins = .*$/m,'trusted_origins = ['+JSON.stringify(input.publicUrl)+']')
config=config.replace('http://127.0.0.1:8333',input.endpoint).replace('region = "us-east-1"','region = '+JSON.stringify(input.region)).replace('bucket = "openpencil"','bucket = '+JSON.stringify(input.bucket)).replace('force_path_style = true','force_path_style = '+Boolean(input.pathStyle))
config=config.replace('[authentication.trusted_proxies]\nheaders = []\naddresses = []','[authentication.trusted_proxies]\nheaders = ["x-forwarded-for"]\naddresses = ["127.0.0.1", "::1"]')
const email=input.smtpHost?`[email]\ntransport = "smtp"\nfrom = ${JSON.stringify(input.mailFrom)}\n\n[email.smtp]\nhost = ${JSON.stringify(input.smtpHost)}\nport = ${input.smtpPort}\nsecure = ${input.smtpPort===465}\n\n`:'[email]\ntransport = "none"\n\n'
if(!input.smtpHost&&!input.preview)throw Error('Configure a real SMTP service before production')
config=config.replace(/\[email\][\s\S]*?(?=\[workers.email\])/,()=>email)
await write('config/openpencil-cloud.toml',config)
const settings={publicUrl:input.publicUrl,postgresPort:input.postgresPort||54329,nodePort:input.nodePort||18787,assetsHost:input.assetsHost||''}
await write('config/runtime.json',JSON.stringify(settings,null,2))
const origin=new URL(settings.publicUrl),http=origin.protocol==='http:'
const assets=settings.assetsHost?`\n    @static path /assets/* /brand/*\n    handle @static {\n        reverse_proxy https://${settings.assetsHost} {\n            header_up Host ${settings.assetsHost}\n            header_up -Cookie\n            header_up -Authorization\n        }\n    }\n`:''
const caddy=`{\n    admin off\n}\n\n${http?settings.publicUrl:origin.host} {\n    encode zstd gzip\n${assets}\n    handle {\n        reverse_proxy 127.0.0.1:${settings.nodePort}\n    }\n}\n`
await write('config/Caddyfile',caddy)
console.log('Configuration written. No existing database/auth secret was replaced. Run Check-Storage.ps1 before Start.ps1.')
