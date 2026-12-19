'use strict';
// Optional rebuild of a display texture, not an elevation data product.
// See docs/entrance.md for URLs, input hashes and tool versions.
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');

const W=4320, H=2160;
const sha=data=>createHash('sha256').update(data).digest('hex');

// Two OPeNDAP responses, in increasing latitude with 0..360 longitudes.
// Validate every coordinate before rearranging in the map's NW-first order.
function unpack(bytes,rows,start,z){
  const n=rows*W;
  let cursor=bytes.indexOf('\nData:\n')+7;
  assert.ok(cursor>6);
  function array(len){
    assert.equal(bytes.readUInt32BE(cursor),len);
    assert.equal(bytes.readUInt32BE(cursor+4),len);
    cursor+=8;
  }
  array(n);
  for(let j=0;j<rows;j++){
    const offset=(H-1-start-j)*W;
    for(let i=0;i<W;i++){
      const metres=bytes.readFloatBE(cursor);
      cursor+=4;
      assert.ok(metres>=-11500 && metres<9000);
      z[offset+(i+W/2)%W]=metres;
    }
  }
  function axis(len,first){
    array(len);
    for(let i=0;i<len;i++){
      const expected=first+(i+.5)/12;
      assert.ok(Math.abs(bytes.readDoubleBE(cursor)-expected)<1e-8);
      cursor+=8;
    }
  }
  axis(rows,-90+start/12);
  axis(W,0);
  assert.equal(cursor,bytes.length);
}

function shade(z){
  const out=Buffer.alloc(z.length);
  for(let j=0;j<H;j++){
    for(let i=0;i<W;i++){
      const k=j*W+i, h=z[k];
      const west=z[i ? k-1 : k+W-1], east=z[i===W-1 ? k-W+1 : k+1];
      const north=z[j ? k-W : k], south=z[j===H-1 ? k : k+W];
      const slope=Math.tanh((east-west+south-north)/650);
      const level=h<0 ? 1.16+.48*Math.max(-1,h/5800) : .90+.31*Math.min(1,h/3500);
      const contrast=h<0 ? .38 : .51;
      out[k]=Math.min(255,Math.round(128*level*(1+contrast*slope)));
    }
  }
  return out;
}

async function build(south,north,path){
  const sharp=require('sharp');
  const z=new Float32Array(W*H);
  const a=fs.readFileSync(south), b=fs.readFileSync(north);
  const source=require('../data/live-relief.json');
  assert.equal(sha(a),source.inputs[0].sha256);
  assert.equal(sha(b),source.inputs[1].sha256);
  unpack(a,540,0,z);
  unpack(b,1620,540,z);
  const raw=shade(z);
  assert.equal(sha(raw),source.uncompressed_shading_sha256);
  const data=await sharp(raw,{raw:{width:W,height:H,channels:1}})
    .resize(3072,1536,{kernel:'lanczos3'}).webp({quality:89,effort:6}).toBuffer();
  console.log('raw',sha(raw),'WebP',sha(data),data.length);
  fs.writeFileSync(path,data,{flag:'wx'});
}
if(require.main===module)build(...process.argv.slice(2)).catch(e=>{console.error(e);process.exitCode=1;});
