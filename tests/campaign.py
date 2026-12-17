"""Exercise the development server in a new browser context, sampling WebGL frames."""
import shutil
from playwright.sync_api import sync_playwright

p = sync_playwright().start()
b = p.chromium.launch(executable_path=shutil.which("chromium"), args=["--enable-unsafe-swiftshader"])
page = b.new_page(viewport=dict(width=1100, height=640))
errors = []
page.on("pageerror", lambda e: errors.append(str(e)))
page.on("console", lambda msg: errors.append(msg.text) if msg.type=="error" else None)
page.set_default_timeout(120000)
# Access state in a test-only module response. Keep game timing, simulation and UI handlers intact.
def expose(route):
 r=route.fetch()
 route.fulfill(response=r,body=r.text()+'\nwindow.av={get state(){return {s,f,page,c}},loop,draw:battle};')
page.route('**/main.js*',expose)
page.add_init_script("window.requestAnimationFrame=fn=>{window.frame=fn;return 1}")
page.add_init_script("let seed=42; Math.random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296)")
page.goto('http://localhost:5173')
page.wait_for_function('!!window.av',polling=100)
page.evaluate('''()=>{
window.hit=t=>{
 const el=[...document.querySelectorAll('button:enabled')].find(x=>x.innerText.includes(t))
 if(!el)throw new Error(t+document.body.innerText)
 el.click()
}
hit('ニューゲーム');hit('NORMAL');hit('スキップ');hit('出撃')
}''')
for c in range(12):
 print(c,page.evaluate('''c=>{
 const {f,s,page}=av.state
 if(f.c!==c||page!=='battle')throw Error(page)
 let j=0,last=-1
 while(!f.end&&j<54000){
  let k=[];k[10]=k[11]=k[13]=true;k[8]=k[9]=true;k[2+Math.floor(j/95)%2]=true;k[Math.floor((j+20)/50)%2]=true;
  f.tick(1/60,k)
  if(j===300||f.stage>last){av.draw(f,.016);last=f.stage}
  j++
 }
 av.loop(performance.now()+130)
 if(av.state.page!=='clear')throw Error(f.end+' '+f.t)
 hit('戦績を確認')
 const data=[s.level,f.r.time|0,f.stage,s.ac]
 if(c!==11){
  hit('格納庫へ')
  for(let i of [0,1,3,4,6]){
   let btn=document.querySelectorAll('.side .line')[i].querySelector('button:enabled')
   if(btn)btn.click()
  }
  hit('次の任務');hit('ミッションへ');hit('スキップ');hit('出撃')
 }else{
  hit('終幕へ');hit('スキップ')
  if(av.state.page!=='extras')throw Error('extras')
 }
 return data
}''',c),flush=True)
page.reload()
page.wait_for_function('!!window.av',polling=100)
assert page.evaluate('av.state.s.level') == 12
assert not errors, errors
b.close()
p.stop()
print("Campaign, ending and persistence OK")
