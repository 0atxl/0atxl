// node export.mjs [dark|light]   (Chromium, Playwright and ffmpeg)
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {promisify} from 'node:util';
import {execFile} from 'node:child_process';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const run=promisify(execFile);
const dir=path.dirname(fileURLToPath(import.meta.url));
const temp=await fs.mkdtemp(path.join(os.tmpdir(),'contribution-billboard-fixed-'));
const themes=process.argv[2]?[process.argv[2]]:['dark','light'];
let browser;
try {
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  const page=await browser.newPage();
  await page.goto(pathToFileURL(path.join(dir,'preview.html')).href+'?still');
  await page.evaluate(()=>window.filmReady);
  const frames=await page.evaluate(()=>Billboard.durationTicks/3);
  for(const theme of themes){
    if(!['dark','light'].includes(theme))throw Error('Expected dark or light');
    const pattern=path.join(temp,'frame-%03d.png');
    for(let i=0;i<frames;i+=8){
      const images=await page.evaluate(({i,theme,count})=>{
        const canvas=document.querySelector('canvas');
        return Array.from({length:count},(_,k)=>{
          Billboard.draw(canvas,(i+k)*3,theme);
          return canvas.toDataURL('image/png').split(',')[1];
        });
      },{i,theme,count:Math.min(8,frames-i)});
      await Promise.all(images.map((b64,k)=>fs.writeFile(pattern.replace('%03d',String(i+k).padStart(3,'0')),Buffer.from(b64,'base64'))));
    }
    const ff=['-hide_banner','-loglevel','error','-y','-framerate','20','-i',pattern];
    const palette=path.join(temp,'palette.png'), gif=path.join(temp,theme+'.gif');
    await run('ffmpeg',[...ff,'-vf','palettegen=stats_mode=full:max_colors=96','-frames:v','1',palette]);
    await run('ffmpeg',[...ff,'-i',palette,'-lavfi','paletteuse=dither=none:diff_mode=rectangle','-loop','0',gif]);
    const {size}=await fs.stat(gif);
    if(size>=5000000) throw Error(theme+' GIF exceeds 5,000,000 bytes: '+size);
    await fs.mkdir(path.join(dir,"exports"),{recursive:true});
    const dest=path.join(dir,'exports','contribution-billboard-fixed-'+theme+'.gif');
    await fs.copyFile(gif,dest);
    console.log(theme,size,'bytes');
  }
}finally{
  await browser?.close();
  await fs.rm(temp,{recursive:true,force:true});
}
