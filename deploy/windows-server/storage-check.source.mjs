import {readFile} from 'node:fs/promises'
import {createHash,randomUUID} from 'node:crypto'
import {S3Client,PutObjectCommand,HeadObjectCommand,GetObjectCommand,CopyObjectCommand,DeleteObjectCommand,CreateMultipartUploadCommand,UploadPartCommand,CompleteMultipartUploadCommand,AbortMultipartUploadCommand} from '@aws-sdk/client-s3'
import {getSignedUrl} from '@aws-sdk/s3-request-presigner'
const root=new URL('./',import.meta.url),config=await readFile(new URL('config/openpencil-cloud.toml',root),'utf8')
const field=n=>{const match=config.match(new RegExp('^'+n+' = "([^"]+)"','m'));if(!match)throw Error('Missing storage config '+n);return match[1]}
const bucket=field('bucket'),origin=field('public_url'),secrets=JSON.parse(await readFile(new URL('secrets/service-secrets.json',root),'utf8'))
const safe=value=>{let text=String(value??'');for(const s of [secrets.s3AccessKey,secrets.s3Secret,secrets.databasePassword,secrets.authSecret])if(s)text=text.split(s).join('[REDACTED]');return text.slice(0,900)}
function xmlError(xml){const result={};for(const name of ['Code','Message','RequestId','EC','ArgumentName']){const match=xml.match(new RegExp('<'+name+'>([\\s\\S]*?)</'+name+'>'));if(match)result[name]=safe(match[1])}return result}
async function requireResponse(response,label){if(response.ok)return;let text='';try{text=await response.text()}catch{};const error=Error(label);error.details={httpStatus:response.status,...xmlError(text)};throw error}
const metadataKey='openpencil-sha256',hash=b=>createHash('sha256').update(b).digest('base64')
const s3=new S3Client({endpoint:field('endpoint'),region:field('region'),forcePathStyle:/^force_path_style = true/m.test(config),requestChecksumCalculation:'WHEN_REQUIRED',responseChecksumValidation:'WHEN_REQUIRED',credentials:{accessKeyId:secrets.s3AccessKey,secretAccessKey:secrets.s3Secret}})
const key='deployment-check/'+randomUUID(),copied=key+'-copy',multipart=key+'-multipart',createdKeys=new Set();let uploadId,success=false,stage='prepare signed upload'
console.log('Storage endpoint:',field('endpoint'));console.log('Bucket:',bucket)
try {
 const bytes=Buffer.from('IkunD deployment probe '+randomUUID()),checksum=hash(bytes)
 const url=await getSignedUrl(s3,new PutObjectCommand({Bucket:bucket,Key:key,ContentType:'application/octet-stream',Metadata:{[metadataKey]:checksum}}),{expiresIn:120,unhoistableHeaders:new Set(['x-amz-meta-'+metadataKey])})
 stage='presigned PUT';const put=await fetch(url,{method:'PUT',headers:{'Content-Type':'application/octet-stream',['x-amz-meta-'+metadataKey]:checksum},body:bytes});await requireResponse(put,'Signed upload refused');createdKeys.add(key);console.log('PASS presigned upload')
 stage='browser CORS';const cors=await fetch(url,{method:'OPTIONS',headers:{Origin:origin,'Access-Control-Request-Method':'PUT','Access-Control-Request-Headers':'content-type,x-amz-meta-'+metadataKey}});await requireResponse(cors,'CORS preflight refused')
 if(cors.headers.get('access-control-allow-origin')!==origin)throw Error('Bucket CORS must allow exact origin '+origin)
 const expose=(cors.headers.get('access-control-expose-headers')||'').toLowerCase().split(',').map(s=>s.trim());if(!expose.includes('etag')&&!expose.includes('*'))throw Error('CORS must expose ETag for multipart uploads');console.log('PASS browser-origin CORS preflight')
 stage='SHA-256 metadata';const head=await s3.send(new HeadObjectCommand({Bucket:bucket,Key:key}));if(head.Metadata?.[metadataKey]!==checksum)throw Error('Application SHA-256 metadata did not survive')
 stage='presigned GET';const getUrl=await getSignedUrl(s3,new GetObjectCommand({Bucket:bucket,Key:key}),{expiresIn:120}),get=await fetch(getUrl);await requireResponse(get,'Signed download refused');if(hash(new Uint8Array(await get.arrayBuffer()))!==checksum)throw Error('Signed GET content mismatch');console.log('PASS presigned download and application metadata')
 stage='object copy';await s3.send(new CopyObjectCommand({Bucket:bucket,Key:copied,CopySource:bucket+'/'+key}));createdKeys.add(copied);console.log('PASS object copy')
 const parts=[Buffer.alloc(5*1024*1024,1),Buffer.from('IkunD final part')],totalHash=hash(Buffer.concat(parts))
 stage='multipart create';const created=await s3.send(new CreateMultipartUploadCommand({Bucket:bucket,Key:multipart,Metadata:{[metadataKey]:totalHash}}));uploadId=created.UploadId;if(!uploadId)throw Error('Missing multipart upload ID')
 const complete=[]
 for(let i=0;i<parts.length;i++){stage='multipart part '+(i+1);const partUrl=await getSignedUrl(s3,new UploadPartCommand({Bucket:bucket,Key:multipart,UploadId:uploadId,PartNumber:i+1}),{expiresIn:120});const res=await fetch(partUrl,{method:'PUT',body:parts[i]});await requireResponse(res,'Multipart part refused');if(!res.headers.get('etag'))throw Error('Missing part ETag');complete.push({PartNumber:i+1,ETag:res.headers.get('etag')})}
 stage='multipart complete';await s3.send(new CompleteMultipartUploadCommand({Bucket:bucket,Key:multipart,UploadId:uploadId,MultipartUpload:{Parts:complete}}));uploadId=null;createdKeys.add(multipart)
 const object=await s3.send(new GetObjectCommand({Bucket:bucket,Key:multipart}));if(hash(await object.Body.transformToByteArray())!==totalHash)throw Error('Multipart result mismatch');console.log('PASS presigned multipart upload');success=true
} catch(error){console.error('FAIL stage:',stage);console.error(JSON.stringify(error.details??{code:safe(error.Code||error.name),message:safe(error.message),httpStatus:error.$metadata?.httpStatusCode,requestId:error.$metadata?.requestId,EC:safe(error.EC)},null,2));console.error('No credentials or signed URLs are included above.')
} finally {
 if(uploadId)try{await s3.send(new AbortMultipartUploadCommand({Bucket:bucket,Key:multipart,UploadId:uploadId}))}catch(error){success=false;console.error('FAIL abort probe multipart:',safe(error.name))}
 let cleaned=true
 for(const Key of createdKeys)try{await s3.send(new DeleteObjectCommand({Bucket:bucket,Key}))}catch(error){cleaned=false;success=false;console.error('FAIL cleanup probe:',Key,safe(error.name),error.$metadata?.httpStatusCode)}
 if(createdKeys.size&&cleaned)console.log('PASS single-object probe cleanup');else if(!createdKeys.size)console.log('No successfully created probe objects to delete.')
 s3.destroy()
}
if(!success)process.exitCode=1
