// Reads the authenticated GitHub CLI's public calendar query. --stdin accepts
// a saved result from the same query for reproducible/offline renders.
import {execFileSync} from 'node:child_process';
import {readFileSync, writeFileSync, renameSync, existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const query = `query($login: String!) {
  user(login: $login) {
    contributionsCollection {
      contributionCalendar {
        weeks { contributionDays { date weekday contributionLevel contributionCount } }
      }
    }
  }
}`;
const login = process.env.PROFILE_LOGIN || '0atxl';
const response = process.argv.includes('--stdin') ? readFileSync(0, 'utf8') :
  execFileSync('gh', ['api', 'graphql', '-f', 'query='+query, '-f', 'login='+login], {encoding:'utf8'});
const {data, errors} = JSON.parse(response);
if (errors?.length) throw Error(errors.map(e=>e.message).join('\n'));

const days = data?.user?.contributionsCollection?.contributionCalendar?.weeks?.flatMap(w=>w.contributionDays);
if (!days?.length) throw Error('GitHub returned no dated calendar cells');
const levels = ['NONE','FIRST_QUARTILE','SECOND_QUARTILE','THIRD_QUARTILE','FOURTH_QUARTILE'];
const dayMs = 86400000;
const first = Date.parse(days[0].date+'T00:00:00Z');
const end = Date.parse(days.at(-1).date+'T00:00:00Z');
const start = end-(52*7+new Date(end).getUTCDay())*dayMs;
if (!Number.isFinite(start) || first>start+6*dayMs) throw Error('Incomplete annual contribution calendar');
const columns = Array.from({length:53},()=>[]);
const counts = {};
for (const [i,d] of days.entries()) {
  const when=first+i*dayMs;
  const date=new Date(when);
  const level=levels.indexOf(d.contributionLevel);
  if (date.toISOString().slice(0,10)!==d.date || date.getUTCDay()!==d.weekday || level<0 || !Number.isSafeInteger(d.contributionCount) || d.contributionCount<0)
    throw Error('Invalid or discontinuous GitHub day at '+d.date);
  const offset=(when-start)/dayMs;
  if (offset<0) continue;
  const week=columns[Math.floor(offset/7)];
  while (week.length<d.weekday) week.push('.');
  week.push(String(level));
  if(d.contributionCount>0) counts[d.date]=d.contributionCount;
}
const weeks=columns.map(w=>w.join(''));
const file=fileURLToPath(new URL('./calendar.js',import.meta.url));
const oldSource=existsSync(file)?readFileSync(file,'utf8'):'';
const record=oldSource.match(/^const calendarData = (.+);$/m);
const stored=record?JSON.parse(record[1]):null;
const previous=stored?.login===login?stored:null;
const isoStart=new Date(start).toISOString().slice(0,10);
const latestDays=Object.keys(counts).reverse();
function oldLevel(date){
  if(!previous) return null;
  const i=(Date.parse(date)-Date.parse(previous.start))/dayMs;
  const cell=previous.weeks[Math.floor(i/7)]?.[i%7];
  return cell && cell!=='.'?Number(cell):0;
}
// A date key survives Sunday rollovers. Keep delayed work in order, merging
// further increases on a queued date into its one physical plate.
const waiting=new Map((previous?.pending??[]).filter(s=>counts[s.date]>0).map(s=>[s.date,s]));
const increases=previous?latestDays.filter(d=>counts[d]>(previous.counts[d]??0)):latestDays.slice(0,1);
for(const date of increases){
  if(!waiting.has(date)) waiting.set(date,{date,before:oldLevel(date)});
}
const queue=[...waiting.values()];
const route=queue.length?queue.slice(0,8):(previous?.route??[]).filter(s=>counts[s.date]>0);
if(!route.length && latestDays.length) route.push({date:latestDays[0],before:null});
const state={login,start:isoStart,through:days.at(-1).date,weeks,counts,route,pending:queue.slice(8)};
const source='// Generated from GitHub. Route entries identify calendar dates, not column offsets.\n'+
  'const calendarData = '+JSON.stringify(state)+';\nconst contributionWeeks = calendarData.weeks;\n';
const changed=oldSource!==source;
if(changed){
  const temp=file+'.tmp-'+process.pid;
  writeFileSync(temp,source);
  renameSync(temp,file);
}
console.log((changed?'Updated':'Unchanged')+' calendar through '+days.at(-1).date+'; crew dates: '+route.map(s=>s.date).join(', '));
