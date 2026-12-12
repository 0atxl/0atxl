const Billboard = (() => {
  const {mix,clamp,ramp,between,pt,at,line,rect,oval,local,plate,standing,pose}=Drawing;
  const dayMs=86400000, referenceDay=Date.parse(calendarData.start);
  const active=contributionWeeks.flatMap((column,week)=>[...column].flatMap((cell,row)=>{
    if(Number(cell)>0){
      const date=new Date(referenceDay+(week*7+row)*dayMs).toISOString().slice(0,10);
      return [{week,row,date,level:Number(cell)}];
    }
    return [];
  }));
  const byDate=new Map(active.map(cell=>[cell.date,cell]));
  const stops=new Set(calendarData.route.map(stop=>byDate.get(stop.date)).filter(Boolean));
  // Fill the remaining deliveries with real plates from across the calendar.
  const visitedWeeks=new Set([...stops].map(cell=>cell.week));
  for(const week of [0,26,43,13,36,48,20,52]){
    const remaining=active.filter(cell=>!stops.has(cell));
    if(stops.size>=8 || !remaining.length) break;
    const unvisited=remaining.filter(cell=>!visitedWeeks.has(cell.week));
    const choices=unvisited.length?unvisited:remaining;
    const chosen=choices.reduce((best,d)=>Math.abs(d.week-week)<Math.abs(best.week-week)?d:best);
    stops.add(chosen);visitedWeeks.add(chosen.week);
  }
  const [first,...rest]=stops;
  const direction=first?.week>=26?-1:1;
  rest.sort((a,b)=>direction*(a.week-b.week || a.row-b.row));
  const itinerary=first?[first,...rest]:[];
  const jobs=itinerary.map((cell,i)=>{
    const y=cell.row*34+14, target=(cell.week-46)*34+14;
    const station=Math.max(Drawing.boardLeft+207,Math.min(Drawing.boardRight-190,target-40));
    const x=target-station, lane=Math.max(-12,Math.min(82,x)), rackX=-109;
    return {...cell,x,y,lane,stand:x+(x>95?-26:28),rackX,home:rackX-25,
      desk:x < -105?153:-173,height:Math.min([42,50,57,46][i%4],252-y),station};
  });
  const ledger=new Map(jobs.map((j,i)=>[j.week*7+j.row,i]));
  const seat=5.93, depart=6.4, workSeconds=3.65, secondsPerStop=5;
  const durationTicks=jobs.length?jobs.length*secondsPerStop*60:60;
  // Keep handoffs at the same tempo. Give longer rail trips more of the loop.
  const distances=jobs.map((j,i)=>{
    const next=jobs[(i+1)%jobs.length];
    return Math.hypot(next.station-j.station,next.y+next.height-j.y-j.height);
  });
  const totalDistance=distances.reduce((sum,d)=>sum+d,0);
  let start=0;
  for(const [i,j] of jobs.entries()){
    j.start=start;
    const share=totalDistance?distances[i]/totalDistance:1/jobs.length;
    j.transit=.75+(secondsPerStop-workSeconds-.75)*jobs.length*share;
    start+=workSeconds+j.transit;
  }
  // On the return pass the faces slip down into the wall, leaving their sockets
  // ready for the next load. Neighbouring plates clear in the order the rig passes.
  const last=jobs.at(-1);
  function installed(index,k){
    if(index>k.i || (index===k.i && k.u<seat)) return 0;
    if(k.j!==last || k.transit===0) return 1;
    const distance=jobs[0].station-last.station;
    const order=(jobs.length-1-index)/Math.max(1,jobs.length-1);
    const position=distance?clamp((jobs[index].station-last.station)/distance):order;
    const crossing=.08+.68*(.8*position+.2*order);
    return 1-ramp(k.travel,crossing,crossing+.18);
  }
  function stage(t){
    let i=0;
    while(i+1<jobs.length && t>=jobs[i+1].start) i++;
    const j=jobs[i],next=jobs[(i+1)%jobs.length],elapsed=t-j.start;
    const transit=clamp((elapsed-workSeconds)/j.transit), travel=ramp(transit,0,1);
    const u=elapsed<workSeconds?elapsed*depart/workSeconds:mix(depart,8.4,transit);
    const deck=mix(j.y+j.height,next.y+next.height,travel);
    const station=mix(j.station,next.station,travel);
    const inertia=Math.sign(next.station-j.station)*Math.sin(2*Math.PI*transit)*Math.sin(Math.PI*transit);
    return {i,j,u,deck,next,travel,transit,station,inertia,
      rackX:j.rackX,home:j.home,desk:mix(j.desk,next.desk,travel)};
  }
  function cargo(k){
    const {j,i,u,deck,rackX}=k;
    const x=at(u,[[0,rackX],[.38,rackX],[.99,rackX-4],[1.38,rackX+1],
      [3.18,j.lane-35],[3.73,j.lane-18],[4.09,j.lane-17],[4.48,mix(j.lane-17,j.x,.32)],[4.95,j.x-7],
      [5.38,j.x-1.5],[5.73,j.x],[seat,j.x]]);
    const step=between(u,1.23,1.52,2.85,3.21);
    const bob=1.25*Math.cos(x/35*Math.PI*4)*step;
    const y=at(u,[[0,deck-18],[.38,deck-18],[.88,deck-28],[1.34,deck-29],
      [3.13,deck-30],[3.7,deck-37],[4.06,deck-37],[4.35,deck-(i===1?28:36)],
      [4.79,j.y+10],[5.11,j.y+2.5],[5.36,j.y-3.5],[5.74,j.y+.6],[seat,j.y]])+bob;
    const a=at(u,[[0,-.22],[.38,-.22],[.81,-.39],[1.28,-.14],[3.14,-.13],[3.74,-.04],
      [4.08,.005],[4.38,i===1?.36:.13],[4.9,.11],[5.24,-.1],[5.52,-.09],[seat,0]]);
    const yaw=at(u,[[0,.48],[.38,.48],[.88,.67],[1.29,.34],[3.2,.34],[3.75,.18],
      [4.3,.29],[4.92,.46],[5.3,.49],[5.76,.08],[seat,0]]);
    return {x,y,a,yaw,blank:true,flat:u>=5.86};
  }
  function rack(c,p,k){
    const {deck,u,rackX}=k;
    rect(c,p.under,rackX-19,deck-8,56,6,1.4);
    for(const dx of [-15,32])rect(c,p.edge,rackX+dx,deck-7,4,7,.8);
    // Feed one plate forward and slide a spare into the back during transit.
    const advance=ramp(u,.68,1.34);
    for(let n=5;n>0;n--){
      if(n===5 && k.transit===0) continue;
      const d=n===5?3+k.travel:n-advance;
      plate(c,p,{x:rackX+d*3.7,y:deck-18-d*1.25,a:-.22,yaw:.48,blank:true});
    }
    rect(c,p.cat,rackX-15,deck-8,2.7,6,1);
  }
  function carrier(k,s){
    const {u,j,deck,rackX,home}=k;
    const x=at(u,[[0,home],[1.09,home],[1.38,home+3],[3.16,j.lane-61],
      [3.73,j.lane-48],[4.23,j.lane-48],[4.57,j.lane-52],[4.93,j.lane-55],[7.28,home],[8.39,home]]);
    const walk=Math.max(between(u,1.16,1.49,2.98,3.24),between(u,4.86,5.17,7.04,7.33));
    const facing=u>4.65&&u<7.17?-1:1;
    const a=standing(x,deck,facing,walk);
    const collect=u<.35?1:1-ramp(u,.35,1.25);
    const nextCollect=ramp(u,7.5,8.37);
    const squat=Math.max(collect,nextCollect);
    pose(a,squat,{hip:[x-1,deck-18],chest:[x+9,deck-34],head:[x+14,deck-45],
      feet:[[x-9,deck],[x+9,deck]],gaze:[.8,1],tilt:.21});
    const take=1-ramp(u,4.03,4.41);
    pose(a,take,{hands:[local(s,-6,12.7),local(s,-13.2,3.5)],gaze:[1,.61]});
    const load=between(u,1.07,1.38,3.1,3.58);
    pose(a,load,{hip:[x-1,deck-25],chest:[x+6,deck-45],head:[x+7,deck-57]});
    const pass=between(u,3.09,3.65,4.13,4.68);
    pose(a,pass,{hip:[x-1,deck-23],chest:[x+10,deck-41],head:[x+14,deck-53],tilt:.14});
    // End the cycle with hands already under the next plate.
    if(nextCollect){
      const next={x:rackX,y:deck-18,a:-.22,yaw:.48};
      pose(a,nextCollect,{hands:[local(next,-6,12.7),local(next,-13.2,3.5)],gaze:[1,.62]});
    }
    return a;
  }
  function fitter(k,s){
    const {i,u,j,deck,travel,next}=k;
    const offset=j.stand-j.x, side=offset<0?-1:1;
    const x=at(u,[[0,j.stand],[1.72,j.stand],[2.76,j.lane+24],[3.67,j.lane+11],[4.09,j.lane+11],
      [4.48,mix(j.lane-17,j.x,.32)+mix(28,offset,.32)],[4.95,j.x-7+offset],[5.23,j.stand]])
      +travel*(next.stand-j.stand);
    const moving=Math.max(between(u,1.82,2.13,3.49,3.76),between(u,4.13,4.33,5.02,5.27),
      j.stand!==next.stand?4*travel*(1-travel):0);
    const a=standing(x,deck,travel>.5?(next.stand<next.x?1:-1):u<1.72||u>4.70?-side:-1,moving);
    const inspect=between(u,-.05,.60,1.8,2.63);
    const low=j.height<44?6:0;
    pose(a,inspect,{hip:[x+side,deck-26+low],chest:[x-7*side,deck-49+low],head:[x-10*side,deck-60+low],
      hands:[[x+5*side,deck-25],[j.x+8*side,j.y+5]],gaze:[-side,.65],tilt:-.11*side});
    const grab=between(u,2.65,3.70,4.17,4.70);
    pose(a,grab,{hip:[x+5,deck-23],chest:[x-6,deck-44],head:[x-9,deck-55],
      feet:[[x+14,deck],[x-9,deck]],gaze:[-1,.57],tilt:-.16});
    const set=between(u,4.19,4.73,6.07,6.63);
    const high=clamp((j.height-34)/29);
    pose(a,set,{hip:[x+4*side,deck-22-high*6],chest:[x-4*side,deck-41-high*10],head:[x-8*side,deck-52-high*11],
      feet:[[x+13*side,deck],[x-5*side,deck-1.7*high]],gaze:[-.98*side,mix(.9,-.5,high)],tilt:-.09*side});
    const dip=i===1?between(u,4.08,4.35,4.40,4.8):0;
    for(const v of [a.hip,a.chest,a.head])v[1]+=dip*6;
    const take=between(u,3.03,3.72,6.05,6.61);
    const slide=ramp(u,4.55,5.25);
    pose(a,take,{hands:[local(s,mix(10,8*side,slide),mix(11,-9.5,slide)),local(s,mix(13,13*side,slide),mix(2,6,slide))]});
    const pull=between(u,6.13,6.55,7.16,7.59);
    pose(a,pull,{hands:[null,[x-15,deck-40]],gaze:[.85,.0]});
    return a;
  }
  // Small object in the clerk's hands: spiral at the spine, a bent corner,
  // and a check that appears only where the moving pencil touches the paper.
  const tickPath=[[-6,0],[-3.1,2.4],[2.4,-3.1]];
  function checkPoint(progress){
    return progress<.34?pt(tickPath[0],tickPath[1],progress/.34):pt(tickPath[1],tickPath[2],(progress-.34)/.66);
  }
  function bookPoint(book,x,y){
    const a=book.angle;return [book.x+x*Math.cos(a)-y*Math.sin(a),book.y+x*Math.sin(a)+y*Math.cos(a)];
  }
  function clerk(k){
    const {u,i,deck,desk}=k,watch=between(u,5.96,6.40,7.31,7.68);
    const x=desk-2.6*k.inertia,y=deck;
    const walking=k.j.desk===k.next.desk?0:4*k.travel*(1-k.travel);
    const a=standing(desk,y,-1,walking);
    const book={x:x-22,y:y-29-4*watch,angle:mix(-.23,-.08,watch)};
    const progress=ramp(u,6.42,7.06),row=-8+(i%4)*5.3;
    const check=checkPoint(progress);
    const tap=between(u,6.09,6.42,7.06,7.31);
    const tip=pt([x-26,y-43],bookPoint(book,check[0]+1,row+check[1]),tap);
    const palm=[tip[0]+4.3,tip[1]-5.3];
    pose(a,1,{chest:[x-4,deck-53],head:[x-6,deck-65+1.7*watch],
      hands:[bookPoint(book,-8,9),palm],gaze:[mix(mix(Math.sign(k.j.x-k.j.desk),Math.sign(k.next.x-k.next.desk),k.travel),-.62,watch),mix(.04,1,watch)],tilt:-.05-.15*watch});
    a.elbows=[-1,-1];
    return {a,book,tip,progress,row};
  }
  function notebook(c,p,k,b){
    const {book,progress}=b,clear=k.i%4===3 || k.j===last?ramp(k.transit,.55,.98):0;
    c.save();c.translate(book.x,book.y);c.rotate(book.angle);
    rect(c,p.under,-11.8,-14.8,24,31,1.8);rect(c,p.paper,-11.1,-14.6,22.7,28.8,1.4);
    rect(c,p.paperLine,-10.7,-14.3,2.2,28,1);
    for(const yy of [-10,-3,4,10]){oval(c,p.mark,-9.1,yy,.78);line(c,p.under,.95,[-11.6,yy-.4],[-9,yy-.4]);}
    for(let row=0;row<4;row++){
      const y=-8+row*5.3;
      c.strokeStyle=p.paperLine;c.lineWidth=.56;c.strokeRect(-5.8,y-2,4.3,4.3);
      line(c,p.paperLine,.58,[.2,y+2.3],[7.5,y+2.3]);
    }
    // A fresh ruled sheet slides over the old checks on the return trip.
    c.save();c.beginPath();c.rect(-8.2+20*clear,-14.2,20*(1-clear),28.5);c.clip();
    for(let row=0;row<4;row++){
      const amount=row<k.i%4?1:row===k.i%4?progress:0;
      if(amount<=0) continue;
      const y=-8+row*5.3, q=checkPoint(amount);
      const start=[-5,y],middle=[-2.1,y+2.4],end=[q[0]+1,q[1]+y];
      line(c,p.mark,1.15,...(amount>.34?[start,middle,end]:[start,end]));
    }
    c.restore();
    if(clear>0 && clear<1)line(c,p.paperLine,.9,[-8+20*clear,-14],[-8+20*clear,14]);
    c.restore();
  }
  function pencil(c,p,b){
    const [x,y]=b.tip;
    line(c,p.under,2.5,[x+1.3,y-1.6],[x+8.5,y-11.4]);
    line(c,p.pencil,1.55,[x+1.5,y-2],[x+8.4,y-11]);
    line(c,p.mark,1.2,[x,y],[x+1.6,y-2.1]);
  }
  const width=1600,height=288,sidePadding=36;
  // Map the entire wall to the same pixels on every animation tick.
  const gridScale=(width-2*sidePadding)/(Drawing.boardRight+3-Drawing.boardLeft);
  const gridLeft=sidePadding-Drawing.boardLeft*gridScale;
  const gridTop=height/2-114*gridScale;
  function leanOnRail(figure,inertia){
    figure.hip[0]-=1.2*inertia;
    figure.chest[0]-=4*inertia;
    figure.head[0]-=5.2*inertia;
    figure.tilt-=.09*inertia;
  }
  function draw(canvas,tick,theme){
    // Frame zero is mid-stride on the first delivery. Playback crosses the
    // seam on that same stride; all turnarounds happen inside the loop.
    const t=(((Math.floor(tick)+90)%durationTicks)+durationTicks)%durationTicks/60;
    const k=jobs.length?stage(t):null;
    const c=canvas.getContext('2d',{alpha:false}),p=Drawing.themes[theme]||Drawing.themes.dark;
    c.setTransform(1,0,0,1,0,0);c.fillStyle=p.bg;c.fillRect(0,0,width,height);
    c.setTransform(gridScale,0,0,gridScale,gridLeft,gridTop);
    Drawing.grid(c,p,ledger,index=>installed(index,k),
      index=>index===k.i?ramp(k.u,seat,seat+.32):1);
    if(!k) return;
    c.translate(k.station,0);
    Drawing.platform(c,p,k.deck);rack(c,p,k);
    const s=cargo(k),o=carrier(k,s),b=fitter(k,s),n=clerk(k);
    leanOnRail(o,k.inertia);leanOnRail(b,k.inertia);leanOnRail(n.a,k.inertia);
    Drawing.body(c,p,'orange',o);Drawing.body(c,p,'blue',b);
    if(k.u<seat)plate(c,p,s);
    Drawing.arm(c,p,'orange',o,1);Drawing.arm(c,p,'blue',b,1);
    Drawing.body(c,p,'scribe',n.a);notebook(c,p,k,n);Drawing.arm(c,p,'scribe',n.a,1);pencil(c,p,n);
  }
  return {draw,durationTicks};
})();
