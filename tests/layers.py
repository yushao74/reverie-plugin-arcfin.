"""Offline regression for marketplace PR 7. Run with a .revplugin path."""
from panel_support import mock, serve, sync_playwright, url

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/chromium")
    p = browser.new_page(viewport={"width":224,"height":328}, offline=True)
    errors=[]
    p.on("pageerror",lambda e: errors.append(str(e)))
    p.route(url+"**",serve)
    p.add_init_script(mock + """
    L=Array.from({length:100},(_,index)=>({index,uuid:'L'+index,name:'L'+index,current:index===99,visible:true}));
    window.change=type=>events['*']({type});
    window.insert=uuid=>{
        L=[{uuid,name:uuid,current:false,visible:true},...L].map((l,index)=>({...l,index}));
    };
    window.writes=[];window.requests=[];window.high=0;window.running=0;
    window.pauseList=false;
    reverie.invokeAsync=async(m,a)=>{
        if(m==='layers.list'){
            const snapshot=L.map(l=>({...l}));
            if(pauseList) {pauseList=false;await new Promise(r=>window.resumeList=r)}
            return {ok:true,value:snapshot};
        }
        if(m==='layers.thumbnail'){
            requests.push(a.index);high=Math.max(++running,high);
            await new Promise(r=>setTimeout(r,8));running--;
            return {ok:true,value:{data:'AAAA/w==',width:1,height:1}};
        }
        if(['layers.setVisible','layers.setActive','layers.duplicate'].includes(m)){
            writes.push([m,a.index,L[a.index]?.uuid]);
        }
        return invoke(m,a);
    };
    """)
    p.goto(url+'ui/panel.html#layer')
    p.wait_for_selector(".hs-stack .card")
    p.wait_for_selector(".act",state="detached")
    ev=p.evaluate
    initial=ev('requests.length')
    ev("""()=>{
      window.oldEye=document.querySelector('.hs-stack button');
      insert('added');change('layers.changed');
      return new Promise(done=>setTimeout(()=>{document.querySelector(".hs-stack button").click();done()},100));
    }""")
    p.wait_for_timeout(320)
    print('100-layer initial / total / peak / writes',initial,ev('requests.length'),ev('high'),ev('writes'))
    assert ev('writes')==[['layers.setVisible',100,'L99']]
    assert 1 <= initial <= 6 and ev('requests.length') <= initial+2 and ev('high')<=2
    ev("oldEye.click()")
    assert ev("writes.length")==1
    # A host reorder with no event must still resolve all three commands by UUID.
    for i,(selector,method) in enumerate([('.hs-stack .card','layers.setActive'),('[data-d]','layers.duplicate'),('.hs-stack button','layers.setVisible')]):
        ev("insert('added'+L.length)")
        p.locator(selector).first.click()
        assert ev('writes.at(-1)')==[method,101+i,'L99']
    # A removed target must never fall through to a neighbour.
    ev("L.pop(); document.querySelector('.hs-stack button').click()")
    assert ev('writes.length')==4
    # Reuse IDs across documents and resolve an old preflight after the switch.
    ev("""()=>{
      pauseList=true;document.querySelector('.hs-stack .card').click();
      change('document.closed'); L=L.map(l=>({...l,name:'new '+l.name}));
      change('document.opened');resumeList();
    }""")
    p.wait_for_function("document.querySelector('.hs-stack .un')?.textContent.startsWith('new ')")
    assert ev('writes.length')==4
    ev("document.querySelector('.hs-stack').scrollTop=99999")
    p.wait_for_function("requests.includes(0)")
    assert ev('high')<=2 and ev('requests.length') < 25
    assert not errors,errors
    print('PASS reindex, stale click, deletion, document switch, cache and viewport scrolling')
    browser.close()
