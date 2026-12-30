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
