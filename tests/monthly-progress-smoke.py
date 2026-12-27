"""Browser test with synthetic workouts; never uses real accounts or cloud data."""
from playwright.sync_api import sync_playwright, expect
import os, shutil, tempfile, subprocess, time, urllib.request, re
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
  return {key:'synthetic-progress',initial:null,empty:true,admin:new URLSearchParams(location.search).has('test-admin'),aiUser:()=>null,
    subscribe(){},async save(){},async logout(){}};
}
""")
    source=(target/"app.js").read_text()
    fixture="""
const testWorkout=(month,day,id,kg)=>{
 const start=+new Date(2026,month,day,10),finish=start+3600000;
 return {id,day:1,trainingWeek:7,version:1,start,finish,end:finish,
  items:[{name:'Test panca',count:1,reps:'10',rest:60}],log:[{i:0,kg,rep:10,time:finish}]};
};
d.history=[testWorkout(10,20,'prior',20),...Array.from({length:12},(_,i)=>testWorkout(11,i+1,'test-'+i,25+i))];
if(new URLSearchParams(location.search).has("live")) {
 const old=d.history.at(-1); old.items[0].count=3; old.log.push({i:0,kg:0,rep:8,time:old.finish},{i:0,kg:0,rep:8,time:old.finish});
 d.session={id:"synthetic-live",day:1,trainingWeek:7,version:1,start:Date.now(),end:0,log:[],items:[{name:"Test panca",count:3,reps:"10",rest:60,notes:"Nota di prova: esegui il movimento con controllo."}]};
}
if(new URLSearchParams(location.search).has("moved")) {
 d.session={id:"synthetic-moved",day:3,version:2,start:Date.now(),end:0,log:[],items:[{name:"Test panca",count:3,reps:"10",rest:60}]};
}
if(new URLSearchParams(location.search).has("dayload")) {
 const day=Number(new URLSearchParams(location.search).get("dayload"));
 d.history=[{...testWorkout(11,1,"pressa-1",50),version:1,day:1},{...testWorkout(11,2,"pressa-3",40),version:1,day:3}];
 d.session={id:"synthetic-dayload",day,version:2,start:Date.now(),end:0,log:[],items:[{name:"Test panca",count:3,reps:"10",rest:60}]};
}
if(new URLSearchParams(location.search).has("archive")) {
 delete d.session;
 d.plans[0]=[{id:+new Date(2026,11,1),releaseDate:"2026-11-29",planName:"Piano precedente",text:"Test",rows:[{day:1,name:"Test panca",count:3,reps:"10",rest:60}]},{id:+new Date(2026,11,12),releaseDate:"2026-12-10",planName:"Piano nuovo",text:"Test",rows:[{day:3,name:"Test panca",count:3,reps:"10",rest:60}]}];
}
if(new URLSearchParams(location.search).has("cycle")) {
 delete d.session;
 d.plans[0]=[{id:77,text:"Test",rows:[1,2,3].map(day=>({day,name:"Test "+day,count:1,reps:"8",rest:0}))}];
 d.history=[{...testWorkout(11,1,"cycle-one",10),version:77,day:1},{...testWorkout(11,2,"cycle-two",10),version:77,day:2}];
}

"""
    assert "const emptyArchive =" in source
    (target/"app.js").write_text(source.replace("const emptyArchive =",fixture+"\nconst emptyArchive =",1))
    server=subprocess.Popen([str(root/"node_modules/.bin/vite"),"--host","127.0.0.1","--port","4186","--strictPort"],cwd=target,stdout=subprocess.DEVNULL,stderr=subprocess.STDOUT)
    try:
        for i in range(60):
            try:
                urllib.request.urlopen("http://127.0.0.1:4186/",timeout=1).close()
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
            page.set_default_timeout(12000)
            errors=[]
            page.on("pageerror",lambda e: errors.append(str(e)))
            page.route("https://**/*",lambda route:route.abort())
            page.goto("http://127.0.0.1:4186/")
            expect(page.locator(".welcome h1")).to_have_text(re.compile(r"^Buon(giorno|asera), Rosy\.$"))
            page.goto("http://127.0.0.1:4186/?test-admin=1")
            expect(page.locator(".welcome h1")).to_have_text(re.compile(r"^Buon(giorno|asera), Admin\.$"))
            page.goto("http://127.0.0.1:4186/")

            page.get_by_role("button",name="Allenamento",exact=True).click()
            month=page.locator(".historyMonth").first
            expect(month).to_contain_text("12 allenamenti")
            expect(month.locator(".historyCard")).to_have_count(5)
            expect(page.locator(".historyMonth").nth(1)).not_to_have_attribute("open","")
            month.locator(".historyCard>summary").first.click()
            exercise=month.locator(".historyExercise").first
            exercise.locator("summary").click()
            expect(exercise.locator("svg.loadTrend")).to_be_visible()
            assert exercise.locator("svg.loadTrend").bounding_box()["height"]>=150
            expect(exercise.locator(".graphValue").last).to_have_text("36")
            month.locator("[data-history-more]").click()
            expect(month.locator(".historyCard")).to_have_count(10)
            month.locator("[data-history-more]").click()
            expect(month.locator(".historyCard")).to_have_count(12)
            expect(page.locator("#trainingHistory .historyKpis").first).to_contain_text("13")
            page.get_by_role("button",name="Progressi",exact=True).click()
            expect(page.locator("#workoutProgress select[data-progress=exercise]")).to_be_visible()
            expect(page.locator("#workoutProgress .loadTrend")).to_be_visible()
            expect(page.locator("#workoutProgress .graphValue").last).to_have_text("36")
            page.locator("[data-progress=month]").select_option("2026-12")
            expect(page.locator("#workoutProgress .historyKpis").first).to_contain_text("12")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1"), "horizontal page overflow"
            page.locator("#library>summary").click()
            page.evaluate("""() => {
              document.querySelector('#library').insertAdjacentHTML('beforeend',
                '<div class="libraryExercise"><b>Rematore con manubri su panca inclinata a presa neutra alternata</b><button type="button" data-rosy-ai="exercise">Spiegazione IA</button></div>');
            }""")
            row=page.locator("#library .libraryExercise").last
            for width in [320,360,740]:
                page.set_viewport_size({"width":width,"height":740})
                name=row.locator("b").bounding_box()
                button=row.locator("button").bounding_box()
                assert name["x"]+name["width"]<=button["x"]+1, "button must remain to the right"
                assert abs((name["y"]+name["height"]/2)-(button["y"]+button["height"]/2))<=2, "button moved below the name"
                assert button["x"]+button["width"]<=width, "button clipped"
            page.context.grant_permissions(["notifications"],origin="http://127.0.0.1:4186")
            page.set_viewport_size({"width":360,"height":740})
            page.goto("http://127.0.0.1:4186/?live=1")
            page.get_by_role("button",name="Allenamento",exact=True).click()
            expect(page.locator("header #restAlert")).to_be_visible()
            expect(page.locator("header #restCustomize")).to_be_visible()
            expect(page.locator(".sessionHead .restAlert")).to_have_count(0)
            expect(page.locator(".liveExercise #kg")).to_be_visible()
            help_row=page.locator(".exerciseHelpRow")
            note=help_row.locator("summary")
            ai=help_row.get_by_role("button",name="Spiegazione IA")
            for width in [320,360,740]:
                page.set_viewport_size({"width":width,"height":740})
                n,b=note.bounding_box(),ai.bounding_box()
                assert n["x"]+n["width"]<=b["x"]+1, "Notes collide with AI button"
                assert abs((n["y"]+n["height"]/2)-(b["y"]+b["height"]/2))<=2, "Notes and AI not aligned"
                assert b["x"]+b["width"]<=width, "AI button clipped"
                note.click()
                expect(help_row.locator(".exerciseNotesText")).to_be_visible()
                assert help_row.locator(".exerciseNotesText").bounding_box()["width"]>=n["width"]+b["width"]-2
                note.click()
            page.set_viewport_size({"width":360,"height":740})
            page.locator("#restCustomize").click()
            expect(page.locator("#restPermissionStatus")).to_be_visible()
            page.locator("#messageEditor input[maxlength]").fill("Test recupero")
            page.locator("#phoneText").check()
            page.get_by_role("button",name="Salva messaggio",exact=True).click()
            page.locator("#restCustomize").click()
            expect(page.locator("#messageEditor input[maxlength]")).to_have_value("Test recupero")
            expect(page.locator("#phoneText")).to_be_checked()
            page.locator("#messageEditor button[value=cancel]").click()
            expect(page.locator("#restAlert")).to_have_attribute("aria-pressed","false")
            page.locator("#restAlert").click()
            expect(page.locator("#restAlert")).to_have_attribute("aria-pressed","true")
            for width in [320,360,740]:
                page.set_viewport_size({"width":width,"height":740})
                box=page.locator("#restAlert").bounding_box()
                pencil=page.locator("#restCustomize").bounding_box()
                assert box["x"]+box["width"]<=pencil["x"]+1
                assert pencil["x"]+pencil["width"]<=width
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
            page.fill("#kg","42.5")
            page.fill("#rep","8")
            page.get_by_role("button",name="Serie completata",exact=True).click()
            expect(page.locator(".liveSeriesCount")).to_have_text("Serie completate 1/3")
            expect(page.locator("#kg")).to_have_value("42.5")
            page.fill("#kg","35")
            page.fill("#rep","8")
            page.get_by_role("button",name="Serie completata",exact=True).click()
            expect(page.locator(".liveSeriesCount")).to_have_text("Serie completate 2/3")
            expect(page.locator("#kg")).to_have_value("35")
            expect(page.locator(".liveExercise .loads tbody tr").nth(0).locator("td").nth(1)).to_contain_text("42,5")
            expect(page.locator(".liveExercise .loads tbody tr").nth(1).locator("td").nth(1)).to_contain_text("35")
            page.get_by_role("button",name="Annulla ultima serie",exact=True).click()
            expect(page.locator(".liveSeriesCount")).to_have_text("Serie completate 1/3")
            expect(page.locator("#kg")).to_have_value("35")
            page.get_by_role("button",name="Annulla ultima serie",exact=True).click()
            expect(page.locator(".liveSeriesCount")).to_have_text("Serie completate 0/3")
            page.goto("http://127.0.0.1:4186/?moved=1")
            page.get_by_role("button",name="Allenamento",exact=True).click()
            expect(page.locator("#kg")).to_have_value("36")
            expect(page.locator(".liveExercise .loads>small")).to_contain_text("Giorno 1 (altro giorno)")
            for day,kg in [(1,"50"),(3,"40")]:
                page.goto("http://127.0.0.1:4186/?dayload="+str(day))
                page.get_by_role("button",name="Allenamento",exact=True).click()
                expect(page.locator("#kg")).to_have_value(kg)
                expect(page.locator(".liveExercise .loads>small")).not_to_contain_text("(altro giorno)")
            page.goto("http://127.0.0.1:4186/?archive=1")
            page.get_by_role("button",name="Allenamento",exact=True).click()
            current=page.locator(".planArchiveCard").first
            expect(current).to_contain_text("Rilascio PDF: 10/12/2026")
            expect(current).to_contain_text("Attivazione: 12/12/2026")
            current.get_by_role("button",name="Modifica dati").click()
            page.locator(".planMetadataEditor [name=releaseDate]").fill("2026-12-11")
            page.locator(".planMetadataEditor [name=planName]").fill("Piano corretto")
            page.get_by_role("button",name="Salva dati").click()
            expect(current).to_contain_text("Rilascio PDF: 11/12/2026")
            expect(current).to_contain_text("Piano corretto")
            page.locator(".planOlder>summary").click()
            expect(page.locator(".planOlder .planArchiveCard")).to_contain_text("Rilascio PDF: 29/11/2026")
            page.goto("http://127.0.0.1:4186/?cycle=1")
            page.get_by_role("button",name="Allenamento",exact=True).click()
            panel=page.locator(".cyclePanel")
            expect(panel).to_contain_text("Settimana 1")
            expect(panel).to_contain_text("2/3 giorni")
            for width in [320,360,740]:
                page.set_viewport_size({"width":width,"height":740})
                expect(panel.locator(".cycleTitle")).to_be_visible()
                expect(panel.get_by_role("button",name="Chiudi settimana")).to_be_visible()
                title,close=page.wait_for_function("""() => {
                  const panel=document.querySelector('main .cyclePanel');
                  const title=panel?.querySelector('.cycleTitle'), close=panel?.querySelector('.cycleClose');
                  if(!title || !close) return false;
                  const rects=[title,close].map(e=>{const r=e.getBoundingClientRect();return {x:r.x,width:r.width};});
                  return rects.every(r=>r.width>0) ? rects : false;
                }""").json_value()
                assert title["x"]+title["width"]<=close["x"]+1
                assert close["x"]+close["width"]<=width
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
            page.once("dialog",lambda dialog:dialog.dismiss())
            panel.get_by_role("button",name="Chiudi settimana").click()
            expect(panel).to_contain_text("Settimana 1")
            page.once("dialog",lambda dialog:dialog.accept())
            panel.get_by_role("button",name="Chiudi settimana").click()
            expect(panel).to_contain_text("Settimana 2")
            expect(panel).to_contain_text("0/3 giorni")
            panel.locator(".cycleLog>summary").click()
            expect(panel.locator(".cycleHistoryRow").first).to_contain_text("Incompleta")
            expect(panel.locator(".cycleHistoryRow").first).to_contain_text("2/3")
            for day in [1,2,3]:
                page.get_by_role("button",name="Giorno "+str(day),exact=True).click()
                page.fill("#kg","10")
                page.fill("#rep","8")
                page.get_by_role("button",name="Serie completata",exact=True).click()
                page.get_by_role("button",name="Allenamento",exact=True).click()
            expect(page.locator(".cyclePanel")).to_contain_text("Settimana 3")
            page.locator(".cycleLog>summary").click()
            expect(page.locator(".cycleHistoryRow").first).to_contain_text("Completa")
            expect(page.locator(".cycleHistoryRow").first).to_contain_text("3/3")
            expect(page.locator(".cycleHistoryRow").nth(1)).to_contain_text("Incompleta")
            assert not errors, errors
            print("Monthly diary and single exercise charts: UI smoke passed")
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=15)
