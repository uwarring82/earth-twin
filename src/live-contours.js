// Isolines use the decoded elevations, never the shaded texture. Sampling
// through the inverse camera keeps WebGL and Canvas in the same frame.
(function(){
  'use strict';
  function height(box,u,s,p,marine=false){
    if(!LiveTerrain.locate(box,u,s,p))return NaN;
    const x=p[0]*box.w-.5,y=p[1]*box.h-.5,i=Math.floor(x),j=Math.floor(y);
    if(i<1||j<1||i>=box.w-2||j>=box.h-2)return NaN;
    const k=j*box.w+i, {grid:g,bytes:b,coast}=box, t=x-i, v=y-j;
    // Separate fields prevent a contour joining land and seabed at the
    // coast. Only valid depth coverage permits a submarine contour.
    const valid=k=>b[4*k]===255 && (marine ? box.wet?.[k]===1 :
      !box.wet?.[k] && (coast ? b[4*k+1]<128 : g[k]>0));
    if(!valid(k)||!valid(k+1)||!valid(k+box.w)||!valid(k+box.w+1))return NaN;
    return (g[k]*(1-t)+g[k+1]*t)*(1-v)+(g[k+box.w]*(1-t)+g[k+box.w+1]*t)*v;
  }

  function sample(box,view,R,w,h,marine=false){
    const dx=Math.max(2.5,Math.sqrt(w*h/135000));
    const cols=Math.ceil(w/dx)+1,rows=Math.ceil(h/dx)+1;
    const values=new Float32Array(cols*rows),p=[],tau=2*Math.PI;
    const alpha=marine && box.fade?new Uint8Array(cols*rows):null;
    const phi=view.lat*Math.PI/180,c=Math.cos(phi),s=Math.sin(phi),u=.5+view.lon/360;
    // A telescope window is offset and rolled against the north-up camera.
    const f=view.scope,cr=f?f.cr:1,sr=f?f.sr:0,ox=f?f.x:0,oy=f?f.y:0;
    let low=Infinity,high=-Infinity,total=0,n=0;
    for(let j=0;j<rows;j++){
      const ey=(h/2-j*dx)/R+oy;
      for(let i=0;i<cols;i++){
        const ex=(i*dx-w/2)/R+ox, x=cr*ex+sr*ey, y=cr*ey-sr*ex;
        const z=Math.sqrt(1-x*x-y*y),k=j*cols+i;
        const m=values[k]=height(box,u+Math.atan2(x,c*z-s*y)/tau,c*y+s*z,p,marine);
        if(!Number.isFinite(m))continue;
        if(alpha)alpha[k]=box.fade[Math.floor(p[1]*box.h)*box.w+Math.floor(p[0]*box.w)];
        low=Math.min(low,m);high=Math.max(high,m);
        const a=m-values[k-1],b=m-values[k-cols];
        if(i && Number.isFinite(a+b)){
          total+=Math.sqrt(a*a+b*b);n++;
        }
      }
    }
    const floor=box.z>=13?5:box.z>=11?10:25;
    // Choose round intervals for roughly 13 px of separation on an
    // average slope. A high isolated peak cannot dominate a flat view.
    const wanted=Math.max(floor,Math.min((high-low)/5,13*total/(Math.max(1,n)*dx)));
    const step=[5,10,20,25,50,100,200,250,500,1000,2000,5000].find(x=>x>=wanted*.85)||5000;
    return {values,cols,rows,dx,step,low,high,marine,alpha};
  }

  // Marching squares. Shared integer edge IDs keep the polylines
  // continuous across cell and tile boundaries. The bilinear determinant
  // resolves saddles without depending on the order of traversal.
  function trace({values,cols,rows,dx,step}){
    const levels=new Map();
    for(let j=0;j<rows-1;j++)for(let i=0;i<cols-1;i++){
      const k=j*cols+i,a=values[k],b=values[k+1],c=values[k+cols+1],d=values[k+cols];
      const first=Math.floor(Math.min(a,b,c,d)/step)+1,last=Math.floor(Math.max(a,b,c,d)/step);
      if(!(first<=last) || last-first>10)continue;
      for(let h=first;h<=last;h++){
        const z=h*step;
        if(!levels.has(z))levels.set(z,new Map());
        const edges=levels.get(z),cross=[];
        function add(id,x,y){
          let point=edges.get(id);
          if(!point){
            point={x:(i+x)*dx,y:(j+y)*dx,links:[]};
            edges.set(id,point);
          }
          cross.push(point);
        }
        if((a<z)!==(b<z))add(k*2,(z-a)/(b-a),0);
        if((b<z)!==(c<z))add((k+1)*2+1,1,(z-b)/(c-b));
        if((c<z)!==(d<z))add((k+cols)*2,(z-d)/(c-d),1);
        if((d<z)!==(a<z))add(k*2+1,0,(z-a)/(d-a));
        function link(l,r){l.links.push(r);r.links.push(l);}
        if(cross.length===4 && (a-z)*(c-z)<(b-z)*(d-z)){
          link(cross[0],cross[3]);link(cross[1],cross[2]);
        }else{
          link(cross[0],cross[1]);
          if(cross.length===4)link(cross[2],cross[3]);
        }
      }
    }
    const lines=[];
    for(const [z,edges] of levels){
      // Open chains must start at endpoints. Remaining components close.
      for(const degree of [1,2])for(const start of edges.values()){
        if(start.used||start.links.length!==degree)continue;
        const points=[start];
        let last=null,p=start,length=0;
        while(p&&!p.used){
          p.used=true;
          const q=p.links[0]===last?p.links[1]:p.links[0];
          if(!q)break;
          length+=Math.hypot(q.x-p.x,q.y-p.y);
          points.push(q);
          last=p;p=q;
        }
        if(length>=dx*2)lines.push({points,z,length});
      }
    }
    return lines;
  }

  function layout(lines,step,w,h,avoid,mask=null,mixed=false){
    const labels=[],limit=Math.max(2,Math.min(15,Math.round(w*h/(mixed?115000:76500))));
    // Label the longest index curves first. Prefer a gently bending run
    // with room for an upright number along the local tangent.
    const ordered=lines.filter(l=>l.length>=66).sort((a,b)=>
      Number(b.z%(5*step)===0)-Number(a.z%(5*step)===0)||b.length-a.length);
    const seen=new Set(),again=[];
    const distinct=ordered.filter(line=>{
      if(seen.has(line.z)){again.push(line);return false;}
      seen.add(line.z);return true;
    });
    for(const {points:p,z} of distinct.concat(again)){
      if(labels.length>=limit)break;
      const arm=Math.max(3,Math.floor(22/Math.max(2.5,Math.sqrt(w*h/135000))));
      let best;
      for(let i=arm;i<p.length-arm;i+=3){
        const {x,y}=p[i],a=p[i-arm],b=p[i+arm];
        if(mask && mask.alpha[Math.round(y/mask.dx)*mask.cols+Math.round(x/mask.dx)]<160)continue;
        if(x<40||x>w-40||y<85||y>h-(w<700?136:88))continue;
        const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
        if(d<26)continue;
        if(avoid.some(r=>x>r.left-34&&x<r.right+34&&y>r.top-22&&y<r.bottom+22))continue;
        const bend=Math.abs((x-a.x)*dy-(y-a.y)*dx)/d;
        if(bend>5)continue;
        let space=Math.min(195,x,w-x,y,h-y);
        for(const q of labels){
          const dist=Math.hypot(x-q.x,(y-q.y)*1.3);
          space=Math.min(space,dist*(q.z===z ? .52 : 1));
        }
        if(space<80)continue;
        const steep=Math.abs(dx)<d*.4;
        const score=space-8*bend-20*Math.abs(dy)/d-(steep?200:0);
        if(!best||score>best.score)best={x,y,z,angle:steep?0:Math.atan(dy/dx),score};
      }
      if(best)labels.push(best);
    }
    return labels;
  }

  function fadeEdges(ctx,{cols,rows,dx,alpha}){
    const surface=document.createElement('canvas');
    surface.width=cols;surface.height=rows;
    const scratch=surface.getContext('2d'),image=scratch.createImageData(cols,rows);
    for(let k=0;k<alpha.length;k++)image.data[4*k+3]=alpha[k];
    scratch.putImageData(image,0,0);
    ctx.save();ctx.globalCompositeOperation='destination-in';
    ctx.drawImage(surface,-dx/2,-dx/2,cols*dx,rows*dx);
    ctx.restore();
  }

  function create(canvas){
    let previous,signature;
    function empty(){
      canvas.hidden=true;
      Object.assign(canvas.dataset,{interval:'',lines:0,labels:0,seaInterval:'',landInterval:'',seaLines:0,seaLabels:0});
    }
    function clear(){
      empty();previous=signature=null;
    }
    return function draw(box,view,base,sun,moving,enabled,lang){
      if(!enabled || !sun || !box || view.zoom<64 || moving){
        if(previous)clear();
        return null;
      }
      const w=canvas.parentElement.clientWidth,h=canvas.parentElement.clientHeight;
      const at=view.scope?.centre||view, f=view.scope;
      const night=Projection.basis(at.lat,at.lon).project(sun).z<.1;
      const key=[w,h,view.lat,view.lon,view.zoom,night,lang,devicePixelRatio,...(f?[f.x,f.y,f.cr,f.sr]:[])].join('/');
      if(previous===box && key===signature)return Number(canvas.dataset.interval)||null;
      previous=box;signature=key;
      const layers=[];
      for(const marine of [false,true]){
        if(marine ? !box.wet : box.wet && !box.wet.includes(0))continue;
        const field=sample(box,view,base*view.zoom,w,h,marine);
        if(!(field.high>field.low))continue;
        const lines=trace(field).filter(l=>l.length>=10);
        if(lines.length)layers.push({lines,step:field.step,marine,mask:field.alpha?field:null});
      }
      if(!layers.length){empty();return null;}
      const avoid=[...document.querySelectorAll('#reliefNames span')].filter(el=>el.style.visibility==='visible')
        .map(el=>el.getBoundingClientRect());
      const labels=[];
      for(const {lines,step,marine,mask} of layers){
        const placed=layout(lines,step,w,h,avoid,mask,layers.length>1);
        for(const label of placed){
          labels.push({...label,marine});
          const {x,y}=label;
          avoid.push({left:x-35,right:x+35,top:y-34,bottom:y+34});
        }
      }
      const scale=Math.min(2,devicePixelRatio,Math.sqrt(4200000/(w*h)));
      canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
      const ctx=canvas.getContext('2d');
      ctx.setTransform(scale,0,0,scale,0,0);
      ctx.lineCap=ctx.lineJoin='round';
      // Mask the marine ink first so land contours retain their contrast.
      for(const {lines,step,marine,mask} of layers.slice().reverse()){
        const index=new Path2D(),minor=new Path2D();
        for(const line of lines){
          const path=line.z%(5*step)===0?index:minor;
          path.moveTo(line.points[0].x,line.points[0].y);
          for(const p of line.points)path.lineTo(p.x,p.y);
        }
        ctx.lineWidth=.75;
        ctx.strokeStyle=marine?'#9ee3f277':night?'#b9d6ec70':'#39281680';
        ctx.stroke(minor);
        ctx.lineWidth=1.35;
        ctx.strokeStyle=marine?'#94effad9':night?'#f7d795bb':'#442808c9';
        ctx.stroke(index);
        if(mask)fadeEdges(ctx,mask);
      }
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='600 12px system-ui, sans-serif';
      for(const {x,y,angle,z,marine} of labels){
        ctx.save();ctx.translate(x,y);ctx.rotate(angle);
        const text=(z<0?'−':'')+Math.abs(z).toLocaleString(lang)+' m';
        ctx.strokeStyle=marine||night?'#0c1c2bfa':'#f6e5c4ed';ctx.lineWidth=3.5;
        ctx.strokeText(text,0,0);
        ctx.fillStyle=marine?'#bcf7ff':night?'#ffe5ac':'#36230e';ctx.fillText(text,0,0);
        ctx.restore();
      }
      const sea=layers.find(l=>l.marine),land=layers.find(l=>!l.marine);
      Object.assign(canvas.dataset,{interval:layers[0].step,landInterval:land?.step||'',
        seaInterval:sea?.step||'',seaLines:sea?.lines.length||0,seaLabels:labels.filter(l=>l.marine).length,
        lines:layers.reduce((n,l)=>n+l.lines.length,0),labels:labels.length});
      canvas.hidden=false;
      return layers[0].step;
    };
  }
  globalThis.LiveContours={create};
  if(typeof module!=='undefined')module.exports={sample,trace,layout,height};
})();
