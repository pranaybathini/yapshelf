// Interactive real-site check. No video, screenshots, trace, network archive or chat text in logs.
// Run after building with node scripts/live-save.mjs from apps/extension.
import {chromium} from '@playwright/test';
import path from 'node:path';
import {createInterface} from 'node:readline/promises';

const extension=path.resolve(import.meta.dirname,'../.output/chrome-mv3');
const context=await chromium.launchPersistentContext('',{
 channel:'chromium',headless:false,viewport:null,
 args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`,'--no-first-run','--no-default-browser-check'],
});
const terminal=createInterface({input:process.stdin,output:process.stdout});
context.on('close',()=>terminal.close());
const targets=[['ChatGPT','https://chatgpt.com/',/^https:\/\/chatgpt\.com\/(?:g\/[^/]+\/)?(?:c|share)\/([\w-]+)/],['Claude','https://claude.ai/',/^https:\/\/claude\.ai\/chat\/([\w-]+)/]];
const pages=[];
try{
 const worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker');
 const base=new URL(worker.url()).host;
 for(const [,url] of targets){
 const page=await context.newPage();
 pages.push(page);
 await page.goto(url,{waitUntil:'commit',timeout:30000}).catch(()=>console.log('Navigation incomplete. Check the browser.'));
 }
 console.log('Open a non-private chat with formatted text, a link and an image in each test tab.');
 while(context.pages().length){
 const action=await terminal.question('Enter to check selected chats, status for readiness, quit to close: ');
 if(action==='quit')break;
 for(const [i,[site,,pattern]] of targets.entries()){
 const tab=pages[i];
 const id=pattern.exec(tab.url())?.[1];
 if(action==='status'||!id||tab.isClosed()){
 console.log(site,tab.isClosed()?'tab closed':id?'chat selected':await tab.getByText(/^(log in|sign in|continue with google)$/i).count()?'sign-in required':'no chat selected');
 continue;
 }
 let popup,reader;
 try{
 const active=context.serviceWorkers()[0]??worker;
 const tabId=await active.evaluate(async id=>{
 for(const t of await chrome.tabs.query({})){
 if(t.id===undefined)continue;
 const probe=await chrome.tabs.sendMessage(t.id,{type:'tk:probe'}).catch(()=>null);
 if(probe?.conversationId===id)return t.id;
 }
 },id);
 if(tabId===undefined){console.log(site,'No matching extension tab. Reload the test chat.');continue}
 popup=await context.newPage();
 await popup.goto('chrome-extension://'+base+'/popup.html?tabId='+tabId);
 await popup.getByTestId('save-button').click({timeout:12000});
 const result=popup.getByTestId('save-result');
 await result.waitFor({timeout:120000});
 if(!await result.getByText('View',{exact:true}).count()){console.log(site,'Save failed');continue}
 if(await result.getByText('Review changes').count()){console.log(site,'Review required');continue}
 const warnings=await popup.getByTestId('partial-warning').count()+await popup.getByTestId('image-note').count();
 const opened=context.waitForEvent('page');
 await result.getByText('View',{exact:true}).click();
 reader=await opened;
 await reader.waitForURL(/library\.html#\/conversations\//);
 await reader.route(/^https?:\/\//,route=>route.abort());
 await reader.reload();
 await reader.locator('article .ys-markdown').first().waitFor();
 const counts=await reader.locator('article').evaluate(async el=>{
 const count=s=>el.querySelectorAll(s).length;
 const images=Array.from(el.querySelectorAll('.ys-markdown img'));
 for(const img of images)img.loading='eager';
 const decoded=await Promise.all(images.map(async img=>{try{await img.decode();return img.src.startsWith('blob:')&&img.naturalWidth>0}catch{return false}}));
 return {messages:count('[data-message-id]'),formatted:count('.ys-markdown :is(strong,em,code,ol,ul,h1,h2,h3,table,blockquote)'),links:count('.ys-markdown a[href^="http"]'),localImages:decoded.filter(Boolean).length,missing:count('.ys-md-image')+decoded.filter(x=>!x).length};
 });
 console.log(site,counts.messages&&counts.formatted&&counts.links&&counts.localImages&&!counts.missing&&!warnings?'PASS':'INCOMPLETE',{...counts,warnings});
 }catch{console.log(site,'Check could not finish. Confirm the page is ready and retry.')}
 finally{await popup?.close().catch(()=>{});await reader?.close().catch(()=>{})}
 }
 }
}finally{terminal.close();await context.close()}
