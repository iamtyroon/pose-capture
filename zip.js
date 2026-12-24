// ZIP32 store-only writer. Existing JPEG/video compression is retained. CRC is incremental.
const table = new Uint32Array(256);
for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;table[n]=c>>>0;}
export async function crc32(blob){let c=0xffffffff;const reader=blob.stream().getReader();try{while(true){const {done,value}=await reader.read();if(done)break;for(let i=0;i<value.length;i++)c=table[(c^value[i])&255]^(c>>>8);}}finally{reader.releaseLock();}return (c^0xffffffff)>>>0;}
function header(size){const bytes=new Uint8Array(size);return [bytes,new DataView(bytes.buffer)];}
export async function makeZip(files,progress=()=>{}){
  const parts=[],central=[];let offset=0,centralSize=0;const enc=new TextEncoder(),now=new Date(),time=(now.getHours()<<11)|(now.getMinutes()<<5)|(now.getSeconds()>>1),date=((Math.max(now.getFullYear(),1980)-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate();
  if(files.length>65535)throw new Error('Too many files.');
  for(let i=0;i<files.length;i++){
    const {name,blob}=files[i],n=enc.encode(name),s=blob.size;
    if(s>0xffffffff||offset+30+n.length+s>0xffffffff)throw new Error('ZIP is too large. Download the video separately.');
    progress(i,files.length,name);const crc=await crc32(blob);
    const [l,a]=header(30);a.setUint32(0,0x04034b50,true);a.setUint16(4,20,true);a.setUint16(6,0x0800,true);a.setUint16(10,time,true);a.setUint16(12,date,true);a.setUint32(14,crc,true);a.setUint32(18,s,true);a.setUint32(22,s,true);a.setUint16(26,n.length,true);
    const [c,b]=header(46);b.setUint32(0,0x02014b50,true);b.setUint16(4,20,true);b.setUint16(6,20,true);b.setUint16(8,0x0800,true);b.setUint16(12,time,true);b.setUint16(14,date,true);b.setUint32(16,crc,true);b.setUint32(20,s,true);b.setUint32(24,s,true);b.setUint16(28,n.length,true);b.setUint32(42,offset,true);
    parts.push(l,n,blob);central.push(c,n);centralSize+=46+n.length;offset+=30+n.length+s;
  }
  if(offset+centralSize+22>0xffffffff)throw new Error('ZIP is too large.');
  const [end,v]=header(22);v.setUint32(0,0x06054b50,true);v.setUint16(8,files.length,true);v.setUint16(10,files.length,true);v.setUint32(12,centralSize,true);v.setUint32(16,offset,true);
  return new Blob([...parts,...central,end],{type:'application/zip'});
}
