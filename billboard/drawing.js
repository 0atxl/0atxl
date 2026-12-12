// Orthographic front elevation. Every loose enamel plate has the same outline,
// rolled edges and mounting size as an installed day on the calendar.
const Drawing = (() => {
  const themes={
    dark:{bg:'#0d1117',back:'#11191e',frame:'#27363a',edge:'#40504e',shadow:'#0a1013',socket:'#11161c',
      stud:'#606b75',cat:'#526762',under:'#253532',blank:'#919da9',blankRim:'#d9e1e8',blankSide:'#53616e',levels:['#161b22','#0e4429','#006d32','#26a641','#39d353'],
      rims:['#2b353a','#246547','#36875a','#55b976','#80e198'],sides:['#182125','#0a3628','#105137','#1d7242','#309351'],
      orange:'#ffa55e',orangeFar:'#c27543',blue:'#78b5ff',blueFar:'#4a82b7',scribe:'#e6e5d6',scribeFar:'#98a49d',
      face:'#182229',eye:'#152533',key:'#101a20',paper:'#f4e6b7',paperLine:'#ad9c79',pencil:'#ffc65d',mark:'#33483d'},
    light:{bg:'#ffffff',back:'#f5f8f6',frame:'#c0cdc6',edge:'#8fa69a',shadow:'#cad8cf',socket:'#d2d8df',
      stud:'#89949e',cat:'#93a99e',under:'#6e897b',blank:'#aab6c2',blankRim:'#edf2f7',blankSide:'#61707e',levels:['#eff2f5','#9be9a8','#40c463','#30a14e','#216e39'],
      rims:['#f4f7f4','#bcebc8','#92d7a2','#67bf7b','#41945b'],sides:['#cfdcd2','#82b896','#499d64','#2c854b','#195a33'],
      orange:'#d46625',orangeFar:'#9f532c',blue:'#2879b8',blueFar:'#235c86',scribe:'#475c59',scribeFar:'#748783',
      face:'#fbf4e5',eye:'#182a29',key:'#f9fbf7',paper:'#fff1bd',paperLine:'#bfab79',pencil:'#f3b641',mark:'#374e40'}
  };
  const mix=(a,b,u)=>a+(b-a)*u, clamp=v=>Math.min(1,Math.max(0,v));
  const ease=v=>{v=clamp(v);return v*v*(3-2*v)};
  const ramp=(t,a,b)=>ease((t-a)/(b-a));
  const between=(t,a,b,c,d)=>ramp(t,a,b)*(1-ramp(t,c,d));
  const pt=(a,b,u)=>[mix(a[0],b[0],u),mix(a[1],b[1],u)];
  // A grip keeps its velocity through successive marks on the same stroke.
  // Flat segments and reversals still bring it to rest.
  function tangent(keys,i){
    if(i===0 || i===keys.length-1) return 0;
    const [t,y]=keys[i], [prevT,prevY]=keys[i-1], [nextT,nextY]=keys[i+1];
    const a=(y-prevY)/(t-prevT), b=(nextY-y)/(nextT-t);
    return a*b>0?2*a*b/(a+b):0;
  }
  function at(t,keys) {
    for(let i=1;i<keys.length;i++){
      const [end,b]=keys[i];
      if(t>end) continue;
      const [start,a]=keys[i-1], span=end-start, u=clamp((t-start)/span);
      return mix(a,b,ease(u))+span*u*(1-u)*((1-u)*tangent(keys,i-1)-u*tangent(keys,i));
    }
    return keys.at(-1)[1];
  }
  function line(c,color,w,...points){
    c.beginPath();c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);
    c.strokeStyle=color;c.lineWidth=w;c.lineCap='round';c.lineJoin='round';c.stroke();
  }
  function rect(c,color,x,y,w,h,r=0){
    c.fillStyle=color;if(!r){c.fillRect(x,y,w,h);return}
    c.beginPath();c.roundRect(x,y,w,h,r);c.fill();
  }
  function oval(c,color,x,y,rx,ry=rx){
    c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=color;c.fill();
  }
  function path(c,color,pts){
    c.beginPath();c.moveTo(...pts[0]);for(const p of pts.slice(1))c.lineTo(...p);c.closePath();c.fillStyle=color;c.fill();
  }
  // X is the plate centre. Yaw foreshortens the face; x/y/angle are shared by the grips.
  function local(s,x,y){
    const px=x*Math.cos(s.yaw||0),a=s.a||0;
    return [s.x+px*Math.cos(a)-y*Math.sin(a),s.y+px*Math.sin(a)+y*Math.cos(a)];
  }
  function plate(c,p,s){
    c.save();c.translate(s.x,s.y);c.rotate(s.a||0);
    const yaw=s.yaw||0,fx=Math.cos(yaw),side=1.2+4*Math.abs(Math.sin(yaw)),drop=s.flat?1.8:2.3;
    c.scale(fx,1);
    const rim=s.blank?p.blankRim:p.rims[s.level];
    rect(c,s.blank?p.blankSide:p.sides[s.level],-14+side/fx,-14+drop,28,28,2.5);
    rect(c,s.blank?p.blank:p.levels[s.level],-14,-14,28,28,2.5);
    line(c,rim,s.blank?1.4:.88,[-11.5,-13.45],[10.7,-13.45]);
    if(!s.flat) line(c,rim,1,[-13.45,-10.4],[-13.45,6]);
    if(s.blank){
      oval(c,p.blankSide,-9,-8.5,1.1);oval(c,p.blankSide,9,8.5,1.1);
    }
    c.restore();
  }
  function recess(c,p,x,y){
    rect(c,p.frame,x-14.8,y-14.6,30.3,30.4,2.5);rect(c,p.socket,x-13.8,y-13.6,27.5,27.4,2);
    for(const dx of [-8,8]){
      oval(c,p.stud,x+dx,y-6,1.65);rect(c,p.stud,x+dx-1,y+6,2.5,3.6,.6);
    }
    line(c,p.edge,1,[x-10,y+13],[x+10,y+13]);
  }
  const boardLeft=-46*34-5, boardRight=6*34+34;
  function grid(c,p,ledger,installed,power){
    const right=boardRight, left=boardLeft;
    // The end brackets and the narrow return show the thickness of the display.
    rect(c,p.frame,left+3,0,right-left,239,4);
    rect(c,p.back,left,-5,right-left,240,4);
    line(c,p.edge,1.15,[left+3,-4],[right-4,-4]);
    rect(c,p.frame,left,233,right-left,3.5,1.4);
    for(let col=0;col<contributionWeeks.length;col++){
      const week=contributionWeeks[col],x=(col-46)*34+14;
      for(let row=0;row<7;row++){
        const y=row*34+14;
        // Outline calendar positions outside the dated GitHub response.
        if(row>=week.length || week[row]==='.'){
          c.strokeStyle=p.frame;c.lineWidth=.85;
          c.beginPath();c.roundRect(x-13.4,y-13.4,26.8,26.8,2.45);c.stroke();
          continue;
        }
        const job=ledger.get(col*7+row);
        const level=Number(week[row]);
        const face=job===undefined?1:installed(job);
        if(face<1){
          recess(c,p,x,y);
          if(face>0){
            c.save();c.beginPath();c.roundRect(x-14,y-14,29.5,30,2.5);c.clip();
            plate(c,p,{x,y:y+31*(1-face),level,flat:true});c.restore();
          }
          continue;
        }
        const glow=job===undefined?1:power(job);
        if(glow<1){
          plate(c,p,{x,y,flat:true,blank:true});
          c.save();c.globalAlpha=glow;plate(c,p,{x,y,level,flat:true});c.restore();
        }else if(level===0){
          rect(c,p.sides[0],x-14,y-12.6,28,28,2.45);rect(c,p.levels[0],x-14,y-14,28,28,2.45);
        }else plate(c,p,{x,y,level,flat:true});
      }
    }
  }
  function platform(c,p,y){
    // A suspended work platform keeps all three pairs of feet at the same height.
    const left=-206,right=184;
    for(const x of [left+4,right-5]){
      rect(c,p.frame,x-1.4,-8,2.8,y+8);line(c,p.edge,.65,[x+.8,-8],[x+.8,y]);
      rect(c,p.under,x-5,-12,10,7,1.6);oval(c,p.cat,x,-8,2.4);
    }
    path(c,p.cat,[[left,y],[right,y],[right+4,y-3.3],[left+4,y-3.3]]);
    rect(c,p.under,left,y,right-left,6.4,1.0);line(c,p.edge,.8,[left+1,y+.35],[right-1,y+.35]);
    for(const x of [left+5,right-6]){rect(c,p.frame,x-5,y-3,10,10,2);oval(c,p.cat,x,y+2.3,1.8);}
  }
  function legStep(x,index){
    const stride=35,u=((x/stride+.5*index)%1+1)%1,sw=u<.5?0:ease(u*2-1);
    return [x+(sw-u+.25)*stride, u<=.5?0:-7.8*Math.sin((u-.5)*Math.PI*2)];
  }
  function standing(x,y,facing,walk=0){
    const phase=x/35*Math.PI*2, lift=walk*1.8*Math.cos(phase*2);
    const f=[legStep(x,0),legStep(x,1)].map((p,i)=>pt([x+(i?7:-7),y],[p[0],p[1]+y],walk));
    return {hip:[x,y-30+lift],chest:[x+facing*1.8,y-52+lift],head:[x+facing*3,y-64+lift],
      feet:f,hands:[[x-8+walk*8*Math.sin(phase),y-27+lift],[x+8-walk*8*Math.sin(phase),y-28+lift]],
      facing,gaze:[facing,-.05],tilt:0};
  }
  function pose(s,w,data){
    for(const k of ['hip','chest','head','gaze'])if(data[k])s[k]=pt(s[k],data[k],w);
    for(const k of ['hands','feet'])if(data[k])for(let i=0;i<2;i++)if(data[k][i])s[k][i]=pt(s[k][i],data[k][i],w);
    if(data.tilt!==undefined)s.tilt=mix(s.tilt,data.tilt,w);
  }
  function limb(c,color,width,a,b,bone,side){
    const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)||1;
    const off=Math.sqrt(Math.max(0,bone*bone-d*d*.25))*side;
    const j=[(a[0]+b[0])*.5-dy/d*off,(a[1]+b[1])*.5+dx/d*off];
    const aj=pt(j,a,.2),bj=pt(j,b,.2);
    c.beginPath();c.moveTo(...a);c.lineTo(...aj);c.quadraticCurveTo(...j,...bj);c.lineTo(...b);
    c.lineWidth=width;c.lineCap='round';c.lineJoin='round';c.strokeStyle=color;c.stroke();
  }
  function arm(c,p,id,s,i){
    const color=i?p[id]:p[id+'Far'];
    limb(c,color,3.9,s.chest,s.hands[i],14.7,s.elbows?.[i]??s.facing);
    oval(c,color,...s.hands[i],2.65,2.55);
  }
  function body(c,p,id,s){
    const col=p[id],far=p[id+'Far'], f=s.facing;
    function leg(i,color){
      const foot=s.feet[i];limb(c,color,4.2,s.hip,[foot[0],foot[1]-2],16.35,-f);
      line(c,color,4.3,[foot[0]-2*f,foot[1]-2],[foot[0]+3.9*f,foot[1]-2]);
    }
    leg(0,far);arm(c,p,id,s,0);
    line(c,col,5,s.hip,[(s.hip[0]+s.chest[0])*.5-f,(s.hip[1]+s.chest[1])*.5],s.chest);
    leg(1,col);line(c,col,3.5,s.chest,s.head);
    c.save();c.translate(...s.head);c.rotate(s.tilt);
    if(id==='orange'){
      oval(c,col,0,0,9.3,10.5);oval(c,p.face,0,0,6.8,7.9);
    }else oval(c,col,0,0,9.3,10.5);
    const gx=s.gaze[0]*3.8,gy=s.gaze[1]*3;
    const eyeColor=id==='orange'?col:id==='blue'?'#f5faff':p.bg;
    for(const dx of [-2.6,2.6])oval(c,eyeColor,gx+dx,gy,1,1.55);
    c.restore();
  }
  return {themes,mix,clamp,ease,ramp,between,pt,at,line,rect,oval,path,local,plate,recess,grid,platform,standing,pose,body,arm,boardLeft,boardRight};
})();
