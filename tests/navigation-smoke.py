"""Browser smoke test using only fictitious accounts and a temporary cloud stub."""
from playwright.sync_api import sync_playwright
import os, shutil, tempfile, subprocess, time, urllib.request
from pathlib import Path
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp:
    target=Path(tmp)
    for pattern in ("*.js","*.mjs","*.webp","*.css","index.html","package*.json"):
        for path in root.glob(pattern):
            shutil.copy2(path,target/path.name)
    shutil.copytree(root/"public",target/"public")
    (target/"node_modules").symlink_to(root/"node_modules",target_is_directory=True)
    (target/"cloud.js").write_text("""
export async function connect(){
  const role=localStorage.getItem('demoRole')||'admin';
  if(role==='signed-out'){
    document.querySelector('main').innerHTML='<section id="signIn"><h1>Accesso personale</h1><button id="demoLogin">Accedi come Rosy (test)</button></section>';
    document.querySelector('#demoLogin').onclick=()=>{localStorage.setItem('demoRole','rosy');location.reload()};
    return new Promise(()=>{});
  }
  document.querySelector('#status').textContent=(role==='admin'?'Admin · ':'')+'Sincronizzato';
  return {key:'synthetic-'+role,admin:role==='admin',initial:null,empty:true,
    aiUser:()=>({uid:'fictitious-'+role,getIdToken:async()=>'fake-test-only'}),
    subscribe(){},async save(){},async logout(){localStorage.setItem('demoRole','signed-out');location.reload()}};
}
""")
    # Use the actual application and stylesheet, only substitute the cloud connector.
    server=subprocess.Popen([str(root/"node_modules/.bin/vite"),"--host","127.0.0.1","--port","4182","--strictPort"],cwd=target,stdout=subprocess.DEVNULL,stderr=subprocess.STDOUT)
    try:
        for i in range(60):
            try:
                urllib.request.urlopen("http://127.0.0.1:4182/",timeout=1).close()
                break
            except Exception:
                time.sleep(.5)
        else:
            raise RuntimeError("Test server did not start")
        with sync_playwright() as pw:
            options={"args":["--no-sandbox"]}
            if os.environ.get("CHROMIUM_PATH"): options["executable_path"]=os.environ["CHROMIUM_PATH"]
            browser=pw.chromium.launch(**options)
            page=browser.new_page(viewport={"width":360,"height":740},service_workers="block")
            errors=[]
            page.on("pageerror",lambda e: errors.append(str(e)))
            page.route("https://**/*",lambda route:route.abort())
            page.goto("http://127.0.0.1:4182/")
            page.locator("nav button").nth(4).wait_for()
            assert page.locator("nav button").count()==5
            assert page.locator("#accountExit").is_visible()
            assert page.locator("nav").bounding_box()["y"]+page.locator("nav").bounding_box()["height"]<=740
            page.get_by_role("button",name="Altro",exact=True).click()
            assert page.locator(".rosy-ai input").input_value()=="fictitious-admin"
            page.get_by_role("button",name="Allenamento",exact=True).click()
            page.get_by_role("button",name="Spiegazione esercizio IA",exact=True).click()
            assert page.locator("dialog[open]").is_visible()
            page.get_by_role("button",name="Chiudi",exact=True).click()
            page.get_by_role("button",name="Alimentazione",exact=True).click()
            page.get_by_role("button",name="Preparazione ricetta IA",exact=True).click()
            assert page.locator("dialog[open]").is_visible()
            page.get_by_role("button",name="Chiudi",exact=True).click()
            page.locator("#accountExit").click()
            page.locator("#signIn").wait_for()
            assert not page.locator("#accountExit").count()
            page.locator("#demoLogin").click()
            page.locator("nav button").nth(4).wait_for()
            page.get_by_role("button",name="Altro",exact=True).click()
            assert page.locator(".rosy-ai input").input_value()=="fictitious-rosy"
            assert not page.locator('a[href*="ControlRoom"]').count()
            page.get_by_role("button",name="Esci",exact=True).click()
            page.locator("#signIn").wait_for()
            assert not errors,errors
            browser.close()
        print("PASS: mobile nav, independent app, both AI dialogs and two account switches (simulated).")
    finally:
        server.terminate()
        server.wait(timeout=10)
