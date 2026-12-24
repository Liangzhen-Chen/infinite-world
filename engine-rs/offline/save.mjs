// 存档 v2 的读法。局面只由引擎的 county --inspect-save 解出，与读档走同一条核验；这里只认包的外框，供核对清单和篡改测试用。
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const MAGIC='IND2';
const here=path=>fileURLToPath(new URL(path,import.meta.url));
const exe=here('../target/release/county'+(process.platform==='win32'?'.exe':''));

/**
 * 单文件包拆成清单与各块编码后的字节。
 * @param {Uint8Array} bytes
 */
export function unpack(bytes){
  const buf=Buffer.from(bytes);
  if(buf.toString('latin1',0,4)!==MAGIC)throw Error('不是 IND2 存档包');
  let at=4;
  const part=()=>{
    const size=buf.readUInt32LE(at);
    at+=4+size;
    if(at>buf.length)throw Error('存档包不完整');
    return buf.subarray(at-size,at);
  };
  const manifest=JSON.parse(part().toString('utf8'));
  const blocks=Object.fromEntries(Object.keys(manifest.blocks).map(name=>[name,part()]));
  if(at!==buf.length)throw Error('存档包尾部有多余字节');
  return {format:manifest.format,manifest,blocks};
}

/**
 * 按包的外框重新拼装，不补算任何摘要。
 * @param {{manifest:object,blocks:Record<string,Uint8Array>}} pack
 */
export function repack({manifest,blocks}){
  return Buffer.concat([Buffer.from(MAGIC),...[Buffer.from(JSON.stringify(manifest)),...Object.values(blocks)].flatMap(part=>{
    const size=Buffer.alloc(4);
    size.writeUInt32LE(part.length);
    return [size,part];
  })]);
}

/**
 * 从槽目录按清单拼出整包，与导出的字节相同。
 * @param {string} dir
 */
export function readSlot(dir){
  const manifest=JSON.parse(readFileSync(join(dir,'manifest.json'),'utf8'));
  return repack({manifest,blocks:Object.fromEntries(Object.entries(manifest.blocks)
    .map(([name,row])=>[name,readFileSync(join(dir,'blocks',row.rawSha256+'.bin'))]))});
}

/**
 * 读出清单与局面。source 是槽目录路径或导出的字节，day0 是这份存档对应的创世目录。
 * @param {string|Uint8Array} source
 */
export function inspect(source,day0=here('../target/day0/')){
  const temp=typeof source==='string'?undefined:mkdtempSync(join(tmpdir(),'county-inspect-'));
  try{
    const path=temp?join(temp,'save.ind'):String(source);
    if(typeof source!=='string')writeFileSync(path,source);
    const [manifest,text]=execFileSync(exe,['--inspect-save',here('../../world/'),day0,path],
      {encoding:'utf8',maxBuffer:2**30,stdio:['ignore','pipe','inherit']}).split('\n');
    return {manifest:JSON.parse(manifest),state:JSON.parse(text),text};
  }finally{if(temp)rmSync(temp,{recursive:true});}
}
