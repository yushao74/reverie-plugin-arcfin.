"""Run offline against a packaged .revplugin with Python Playwright and Chromium."""
import json
import sys
from zipfile import ZipFile
from playwright.sync_api import sync_playwright

bundle = ZipFile(sys.argv[1])
assert bundle.testzip() is None
manifest = json.loads(bundle.read("manifest.json"))
url = "http://localhost/"
mock = """
window.logs=[];window.events={};window.denied=false;
window.L=Array.from({length:12},(_,i)=>({current:i===11,index:i,uuid:'l'+i,name:'Layer '+(i+1),visible:true}));
window.db={cfg:JSON.stringify({order:['color','brush','layer','view','keys','time'],off:[],page:location.hash.slice(1)}),seen:'0'};
function invoke(m,a){
 logs.push([m,a]);
 if(denied&&/^(brush.set|colors.set|tool.options.set|canvas[.])/.test(m))return {ok:false,error:'permission denied: layer_write'};
 if(m==='store.set')db[a.key]=a.value;
 const data={'store.get':{value:db[a.key]},'layers.list':L,'brush.engine.get':{size:127,opacity:0.65,flow:0.4},'colors.current':{foreground:'#F4FF22'},'view.get':{zoom:3,rotationDeg:45,flipX:true},'tool.current':{tool:'fill'},'tool.options.get':{amount:.22},'panel.getBounds':{x:42,y:10,viewportWidth:800}};
 return {ok:true,value:data[m]}
}
window.reverie={on:(k,f)=>events[k]=f,invoke, invokeAsync:async(m,a)=>invoke(m,a)};
window.host={invoke:(m,a)=>JSON.stringify(invoke(m,a))};
"""
types = {"js":"text/javascript","html":"text/html","css":"text/css","woff":"font/woff"}
def serve(route):
    name=route.request.url.split("localhost/")[1].split("?")[0].split("#")[0]
    if name not in bundle.namelist():
        return route.abort()
    route.fulfill(body=bundle.read(name),content_type=types[name.split(".")[-1]])

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/chromium")
    p = browser.new_page(viewport={"width":224,"height":328}, offline=True)
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.add_init_script(mock)
    p.route(url+"**",serve)
    p.set_default_timeout(6000)
    ev=p.evaluate

    def open_panel(module):
        p.goto(url+"ui/panel.html?test="+module+"#"+module)
        p.wait_for_selector(".heist" if module else ".dock")
        p.wait_for_selector(".act",state="detached")
        assert not errors,errors

    open_panel("layer")
    assert p.locator(".hs-stack .card").count()==12
    assert ev("""()=>{const stack=document.querySelector('.hs-stack'),nav=document.querySelector('nav'),r=nav.getBoundingClientRect();
    return Array.from(stack.querySelectorAll('button')).every(b=>{
      b.scrollIntoView({block:'center'});const a=b.getBoundingClientRect();
      return document.elementFromPoint(a.x+a.width/2,a.y+a.height/2)===b && nav.getBoundingClientRect().top===r.top &&
      stack.getBoundingClientRect().bottom<=document.querySelector('.hs-foot').getBoundingClientRect().top;
    })}""")
    ev("document.querySelector('.hs-stack').scrollTop=180")
    p.screenshot(path="layer-fixed.png")
    for i in range(12):
        btn=p.locator(".hs-stack button").nth(i)
        btn.evaluate("b=>b.scrollIntoView({block:'center'})")
        btn.click()
    assert ev("logs.filter(x=>x[0]==='layers.setVisible').map(x=>x[1].index)")==list(reversed(range(12)))
    ev("document.querySelector('.hs-stack').scrollTop=180")
    p.locator(".hs-stack button").nth(5).click()
    assert ev("logs.some(([m,a])=>m==='layers.setVisible'&&a.index===6&&a.visible===false)")
    assert ev("document.querySelector('.hs-stack').scrollTop")==180
    p.locator(".hs-rail button").first.click()
    p.wait_for_selector(".hs-body.color")
    assert ev("document.querySelector('.hs-rail').getBoundingClientRect().bottom<=329")
    print("PASS 12 layer buttons, scroll, refresh and navigation")

    open_panel("brush")
    assert p.locator(".hs-stair b").all_text_contents()==["127","65","40","22"]
    ev("denied=true")
    for bar in p.locator(".bars").all():
        bar.click()
    assert p.locator(".hs-stair b").all_text_contents()==["127","65","40","22"]
    assert "权限" in p.locator("#toast").text_content()
    ev("""()=>{denied=false;window.sent=[];window.pending=[];
    reverie.invokeAsync=(m,a)=>{sent.push([m,a]);return new Promise(resolve=>pending.push(resolve))};
    HM.setSize(11);HM.setSize(23);HM.setSize(41)}""")
    ev("pending.shift()({ok:true})")
    assert ev("sent.map(x=>x[1].size)")==[11,41]
    ev("pending.shift()({ok:false,error:'denied'})")
    assert ev("HM.S.brush.size")==11
    ev("HM.setSize(76);pending.shift()({ok:true,value:{size:11,opacity:.8}})")
    ev("pending.shift()({ok:true})")
    assert ev("HM.S.brush.size")==76
    ev("""()=>{reverie.invokeAsync=()=>Promise.reject(Error('offline'));HM.setSize(88)}""")
    assert ev("HM.S.brush.size")==76
    print("PASS brush initialization, rollback, queued drag, stale reads and rejected promises")

    open_panel("view")
    assert p.locator(".hs-angle b").text_content()=="45°"
    a = p.locator(".hs-angle").bounding_box()
    p.mouse.move(a["x"] + 40,a["y"] + 70)
    p.mouse.down()
    p.mouse.move(a["x"] + 140, a["y"] + 70, steps=5)
    p.mouse.up()
    assert p.locator(".hs-angle b").text_content()=="125°"
    ev("HM.setRot(45)")
    ev("denied=true;HM.setRot(90);HM.mirror();HM.setZoom(1)")
    assert ev("HM.S.view")=={"rotationDeg":45,"zoom":3,"flipX":True}
    open_panel("keys")
    assert p.locator(".hs-keys .on").text_content()=="填充"
    for tool in ["brush","eraser","picker","fill"]:
        p.locator(".hs-keys [data-t='"+tool+"']").click()
        assert ev("HM.S.tool")==tool
        assert p.locator(".hs-keys [aria-pressed=true]").count()==1
        assert p.locator(".hs-keys .on").get_attribute("data-t")==tool
    open_panel("color")
    ev("denied=true")
    p.locator(".hs-shards button").first.click()
    assert p.locator(".core b").text_content()=="F4FF22"
    ev("denied=false")
    wheel = p.locator(".hs-burst canvas").first
    r = wheel.bounding_box()
    p.mouse.click(r["x"]+r["width"]/2,r["y"]+r["height"]/2)
    assert p.locator(".core b").text_content()=="F4FF22"
    # Locate each hue independently from the rendered pixel buffer.
    points = wheel.evaluate("""cv=>{
      const g=cv.getContext('2d'),w=cv.width,h=cv.height;
      const data=g.getImageData(0,0,w,h).data;
      const tip=document.querySelector(".tip").getContext("2d").getImageData(0,0,w,h).data;
      for(let j=0;j<data.length;j++) if(tip[j]) data[j]=tip[j];
      return Array.from({length:24},(_,i)=>{
        const rgb=parseInt(HM.hsv2hex(i*15,.89,.99).slice(1),16);
        let x=0,y=0,n=0;
        for(let j=0;j<data.length;j+=4){
          if(data[j+3]===255 && (data[j]<<16|data[j+1]<<8|data[j+2])===rgb){
            x+=(j/4)%w; y+=Math.floor(j/4/w); n++;
          }
        }
        return [x/n, y/n, n];
      })
    }""")
    r = wheel.bounding_box()
    for i,(x,y,n) in enumerate(points):
        assert n>240,(i,n)
        p.mouse.click(r["x"]+x*r["width"]/264,r["y"]+y*r["height"]/200)
        assert ev("Math.round(HM.hex2hsv(HM.S.color)[0]/15)%24")==i, i
    for j in range(15):
        chip = p.locator(".hs-shards button").nth(j)
        color = chip.get_attribute("aria-label")
        chip.click()
        assert ev("HM.S.color")==color
    print("PASS dial drag, four tools, all 24 hue sectors and 15 color chips")

    open_panel("time")
    p.add_script_tag(content=bundle.read("scripts/main.js").decode())
    entries={r["event"]:r["entry"] for r in manifest["listeners"]}
    ev("""entries=>{window.fire=type=>{events['*']({type});if(entries[type]) window[entries[type]]({event:type})};
    window.jobs=()=>logs.filter(x=>x[0]==='jobs.afterScript').map(x=>x[1].args);
    window.now=Date.now();Date.now=()=>now}""",entries)
    p.locator(".hs-foot button").first.click()
    ev("fire('panel.collapsed');fire('panel.collapsed')")
    assert ev("jobs().length")==1
    ev("now+=500;timerTick(jobs()[0]);timerTick(jobs()[0]);fire('panel.collapsed')")
    assert ev("jobs().length")==2
    ev("fire('document.saved')")
    assert ev("HM.S.timer.end>0 && !!db.timer")
    ev("fire('document.closed');timerTick(jobs()[1])")
    assert ev("jobs().length===2 && !db.timer && !HM.S.timer.end")
    ev("HM.startTimer(25);fire('document.opened')")
    assert ev("!db.timer && !HM.S.timer.end")
    ev("HM.startTimer(45);HM.stopTimer();timerTick(jobs().at(-1))")
    assert ev("!db.timer && !HM.S.timer.end")
    ev("HM.startTimer(15);now+=900100;timerTick(jobs().at(-1));timerTick(jobs().at(-1));HM.finishTimer()")
    p.wait_for_timeout(1350)
    assert ev("logs.filter(x=>x[0]==='ui.toast').length===1 && !db.timer && !HM.S.timer.end && !document.querySelector('#toast').textContent")
    print("PASS collapse, duplicate callbacks, document changes, cancel and single reminder")
    p.set_viewport_size({"width":120,"height":264})
    open_panel("")
    assert p.locator("[data-num]").text_content()=="127"
    assert "Layer 12" in p.locator("[data-card]").text_content()
    assert not errors,errors
    assert p.locator("[data-mods] button").count()==6
    p.locator("[data-u]").click()
    p.locator("[data-r]").click()
    assert ev("logs.filter(x=>x[0]==='shortcut.run').map(x=>x[1].id)")==["undo","redo"]
    ev("HM.setSize(500);L[11].name='Layer 12 — very long layer name';HM.loadLayers()")
    assert ev("document.querySelector('[data-size]').scrollWidth<=document.querySelector('[data-size]').clientWidth")
    assert ev("document.querySelector('[data-card]').scrollWidth<=document.querySelector('[data-card]').clientWidth")
    assert ev("HM.mods()")==["color","layer","view","brush","keys","time"]
    assert ev("""()=>Array.from(document.querySelectorAll('.mods button')).every(b=>{
        const r=b.getBoundingClientRect();
        return [0.15,0.5,0.85].every(x=>[0.15,0.5,0.85].every(y=>
            document.elementFromPoint(r.x+r.width*x,r.y+r.height*y).closest('button')===b))
    })""")
    assert ev("""()=>{
        const cfg=HM.S.cfg,root=document.querySelector('.dock'),order=cfg.order;
        const ok=order.every((m,i)=>{
            cfg.order=order.slice(i).concat(order.slice(0,i));cfg.off=cfg.order.slice(i+1);
            HM.dock(root);
            const buttons=Array.from(root.querySelectorAll('.mods button'));
            return buttons.length===i+1 && buttons[0].textContent===HM.TITLE[m] && buttons.every(b=>{
              const r=b.getBoundingClientRect();
              return r.width>=39 && r.height>=32 &&
                [0.1,0.5,0.9].every(x=>[0.1,0.5,0.9].every(y=>
                document.elementFromPoint(r.x+r.width*x,r.y+r.height*y).closest('button')===b));
            })
        });
        cfg.order=order;cfg.off=[];HM.dock(root);return ok;
    }""")
    p.locator(".mods [aria-label='凶器']").click()
    assert p.locator(".wipe .frame").text_content()=="凶器"
    p.set_viewport_size({"width":224,"height":328})
    p.wait_for_selector(".hs-body.brush")
    p.wait_for_selector(".wipe",state="detached")
    for tab in ["调色","凶器","图层","视角","手段","期限","换阵"]:
        p.locator(".hs-rail [aria-label='"+tab+"']").click()
        assert ev("document.querySelector('.hs-view').scrollHeight<=410")
    p.locator(".hs-roster .n").first.click()
    p.locator(".hs-roster .u").nth(2).click()
    assert ev("HM.mods()")==["view","layer","brush","keys","time"]
    p.locator(".hs-back").click()
    p.set_viewport_size({"width":120,"height":264})
    p.wait_for_selector(".dock")
    assert p.locator(".mods button").count()==5
    assert p.locator(".mods .lead").text_content()=="视角"
    assert not errors,errors
    print("PASS dock, labels, shortcuts, navigation, reorder, hide and return")
    browser.close()
