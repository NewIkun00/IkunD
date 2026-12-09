import {readFile} from 'node:fs/promises'
import nodemailer from 'nodemailer'
const root=new URL('./',import.meta.url),read=p=>readFile(new URL(p,root),'utf8')
const config=await read('config/openpencil-cloud.toml'),secrets=JSON.parse(await read('secrets/service-secrets.json'))
const match=config.match(/\[email\.smtp\]([\s\S]*?)(?=\n\[|$)/)
if(!match){console.log('FAIL SMTP is not configured in runtime TOML');process.exit(1)}
const block=match[1],host=block.match(/^host\s*=\s*"([^"]+)"/m)?.[1],port=Number(block.match(/^port\s*=\s*(\d+)/m)?.[1]),secure=/^secure\s*=\s*true/m.test(block)
console.log(JSON.stringify({smtpHost:host,smtpPort:port,ssl:secure,smtpUser:secrets.smtpUser||'(missing)',passwordConfigured:Boolean(secrets.smtpPassword)},null,2))
try{const input=JSON.parse(await read('secrets/credentials.json'));if(input.smtpUser!==secrets.smtpUser||input.smtpPassword!==secrets.smtpPassword)console.log('WARN credentials.json differs from runtime secrets; rerun Configure-Ikundata.ps1 and restart after correcting input.')}catch{}
if(!host||!port||!secrets.smtpUser||!secrets.smtpPassword){console.log('FAIL SMTP host, port, user or application password missing');process.exit(1)}
const transport=nodemailer.createTransport({host,port,secure,auth:{user:secrets.smtpUser,pass:secrets.smtpPassword},connectionTimeout:12000,greetingTimeout:12000,socketTimeout:15000})
try{await transport.verify();console.log('PASS SMTP connection, TLS and login (no email was sent).')}catch(e){let message=String(e.message||'');for(const value of [secrets.smtpPassword,secrets.authSecret,secrets.s3Secret,secrets.databasePassword])if(value)message=message.split(value).join('[REDACTED]');console.log('FAIL SMTP verification');console.log(JSON.stringify({code:e.code,command:e.command,responseCode:e.responseCode,message:message.slice(0,500)},null,2));process.exitCode=1}finally{transport.close()}
