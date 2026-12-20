"""Browser test with synthetic workouts; never uses real accounts or cloud data."""
from playwright.sync_api import sync_playwright, expect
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
  return {key:'synthetic-progress',initial:null,empty:true,admin:false,aiUser:()=>null,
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
            assert not errors, errors
            print("Monthly diary and single exercise charts: UI smoke passed")
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=15)
