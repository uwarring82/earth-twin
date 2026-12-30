// Display-only Ibiza inset. The grid is aligned to the Open Brick Atlas
// studs, 40×40 samples to each stud. See docs/ibiza.md for datum and terms.
(function(){
  'use strict';
  const width=4480,height=3520,W=1120,H=880,tau=2*Math.PI;
  const cached=new Map();
  const names=Array.from({length:16},(_,i)=>'r'+(i>>2)+'c'+(i%4)+'.bin');

  function decode(bytes){
    const n=W*H;
    if(bytes.length!==n*2)throw Error('Bad Ibiza tile size');
    const data=new Uint16Array(n);
    for(let i=0;i<n;i+=W){
      let last=0;
      for(let k=i;k<i+W;k++)last=data[k]=(last+bytes[k]+256*bytes[k+n])&65535;
    }
    return data;
  }

  async function readTile(root,name,pack){
    let body;
    if(pack.inline){
      body=new Blob([Uint8Array.from(atob(pack.inline[name]),c=>c.charCodeAt(0))]).stream();
    }else{
      const response=await fetch(root+name,{integrity:pack.hashes[name],credentials:'omit',
        referrerPolicy:'no-referrer',signal:AbortSignal.timeout(20000)});
      if(!response.ok)throw Error('Missing Ibiza tile');
      body=response.body;
    }
    const raw=await new Response(body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
    return decode(new Uint8Array(raw));
  }
  async function tiles(root,ids,pack){
    const parts=[];
    await Promise.all(ids.map(async id=>{
      const name=names[id];
      if(!cached.has(name)){
        cached.set(name,readTile(root,name,pack).catch(err=>{cached.delete(name);throw err;}));
      }
      parts[id]=await cached.get(name);
    }));
    return parts;
  }

  // The comparison sheet reads all four islands. The globe only reads the
  // tiles touched by the current relief mosaic, after gestures have settled.
  async function load(root){
    const parts=await tiles(root,names.map((_,i)=>i),ibizaPack);
    const grid=new Uint16Array(width*height);
    parts.forEach((data,i)=>{
      const start=(i>>2)*H*width+(i%4)*W;
      for(let y=0;y<H;y++)grid.set(data.subarray(y*W,y*W+W),start+y*width);
    });
    cached.clear();
    return grid;
  }

  // WGS84, UTM 31N forward series (Snyder). Latitude-dependent terms
  // are constant along one row of a Web Mercator mosaic.
  function row(v){
    const phi=Math.atan(Math.sinh(tau*(.5-v))),c=Math.cos(phi),t=Math.tan(phi),T=t*t;
    const e=0.0066943799901413165,ep=e/(1-e),C=ep*c*c;
    const a=6378137*.9996, N=a/Math.sqrt(1-e*Math.sin(phi)**2);
    const M=a*((1-e/4-3*e**2/64-5*e**3/256)*phi
      -(3*e/8+3*e**2/32+45*e**3/1024)*Math.sin(2*phi)
      +(15*e**2/256+45*e**3/1024)*Math.sin(4*phi)-35*e**3/3072*Math.sin(6*phi));
    return (u,p)=>{
      const A=tau*(u-.5-3/360)*c,B=A*A;
      const east=500000+N*A*(1+B*((1-T+C)/6+B*(5-18*T+T*T+72*C-58*ep)/120));
      const north=M+N*t*B*(.5+B*((5-T+9*C+4*C*C)/24+B*(61-58*T+T*T+600*C-330*ep)/720));
      p[0]=(east-340450)/10;
      p[1]=(4332500-north)/10;
    };
  }
  function inside(view){
    return view.lon>=1.15 && view.lon<=1.68 && view.lat>=38.81 && view.lat<=39.135;
  }

  function bounds(box){
    const x=[],y=[],p=[];
    for(const dy of [-.5,.5]){
      const project=row(box.v+dy/box.sy);
      for(const dx of [-.5,.5]){
        project(box.u+dx/box.sx,p);
        x.push(p[0]);y.push(p[1]);
      }
    }
    const left=Math.min(...x)-2,right=Math.max(...x)+2,top=Math.min(...y)-2,bottom=Math.max(...y)+2;
    const ids=[];
    for(let i=0;i<16;i++){
      const l=i%4*W,t=(i>>2)*H;
      if(l<right && l+W>left && t<bottom && t+H>top)ids.push(i);
    }
    return {ids,full:left>=0 && right<=width && top>=0 && bottom<=height};
  }

  function codeAt(parts,x,y){
    if(x<0 || x>=width || y<0 || y>=height)return 0;
    const tile=parts[Math.floor(y/H)*4+Math.floor(x/W)];
    return tile?.[(y%H)*W+x%W]||0;
  }
  function sample(parts,view){
    const p=[];
    row(.5-Math.atanh(Math.sin(view.lat*Math.PI/180))/tau)(.5+view.lon/360,p);
    const x=Math.floor(p[0]),y=Math.floor(p[1]);
    if(x<0 || x>=width || y<0 || y>=height)return undefined;
    const code=codeAt(parts,x,y);
    return code?(code-200)/2:null;
  }

  // 0 outside the survey, 1 ground, 2 water. Never use height as the
  // coastline. Interpolate only inside the land mask to avoid striping
  // in the slope estimates as UTM cells rotate into the Mercator grid.
  function insert(box,grid,parts){
    const {w,h,u,v,sx,sy}=box,mask=new Uint8Array(w*h),p=[];
    for(let j=0;j<h;j++){
      const project=row(v+((j+.5)/h-.5)/sy);
      for(let i=0;i<w;i++){
        project(u+((i+.5)/w-.5)/sx,p);
        const x=Math.floor(p[0]),y=Math.floor(p[1]),k=j*w+i;
        const edge=Math.min(x,y,width-x-1,height-y-1);
        if(edge<0)continue;
        const code=codeAt(parts,x,y);
        if(!code){
          // Fade flat water into the bundled ocean only where global
          // tiles are missing. No seafloor heights come from MDT05.
          mask[k]=!Number.isFinite(grid[k]) && edge<250?3+edge:2;
          grid[k]=Math.min(0,grid[k]||0);
          continue;
        }
        mask[k]=1;
        const l=Math.floor(p[0]-.5),t=Math.floor(p[1]-.5);
        const fx=p[0]-.5-l,fy=p[1]-.5-t;
        const a=codeAt(parts,l,t)||code,b=codeAt(parts,l+1,t)||code;
        const c=codeAt(parts,l,t+1)||code,d=codeAt(parts,l+1,t+1)||code;
        grid[k]=((a*(1-fx)+b*fx)*(1-fy)+(c*(1-fx)+d*fx)*fy-200)/2;
      }
    }
    return mask;
  }

  async function acquire(box){
    return tiles('ibiza/',box.local.ids,ibizaPack);
  }
  globalThis.LiveIbiza={load,inside,bounds,insert,acquire,sample};
  if(typeof module!=='undefined')module.exports={...globalThis.LiveIbiza,decode,row};
})();
