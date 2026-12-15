from playwright.sync_api import sync_playwright
import re
owner='9RufQ5FxofYf2CWvrD6ZElKdFbf2'
admin='qJaf9icrnfSF2wbpJsXzB6zz1LR2'
errors=[]
def click(p,label):
    p.get_by_text(label,exact=True).first.click()
    p.wait_for_timeout(200)
def login(uid):
    p=b.new_page(has_touch=True,viewport=dict(width=390,height=844),service_workers='block')
    p.set_default_timeout(12000)
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.on('dialog',lambda a:(print(a.message),a.accept()))
    user=dict(localId=uid,email='demo@example.invalid',emailVerified=True)
    def intercept(route):
        url=route.request.url
        if url.startswith('http://127.0.0.1:'):
            return route.continue_()
        if 'accounts:signInWithPassword' in url:
            return route.fulfill(json=dict(**user,idToken='demo',refreshToken='demo',expiresIn='3600'))
        if 'accounts:lookup' in url:
            return route.fulfill(json=dict(users=[user]))
        route.abort()
    p.route('**/*',intercept)
    p.goto('http://127.0.0.1:4181/')
    p.wait_for_selector('#signIn')
    assert not p.locator('a[href*="ControlRoom"]').count()
    p.screenshot(path='/tmp/rosy-login.png')
    p.fill('input[type=email]',user['email'])
    p.fill('input[type=password]','demo-only')
    click(p,'Accedi')
    if uid in [owner,admin]:
        sync(p)
    return p
def sync(p):
    p.locator('#status:has-text("Sincronizzato")').wait_for()
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    stranger=login('outsider')
    stranger.get_by_text('Account non autorizzato.',exact=False).first.wait_for()
    assert not stranger.locator('.welcome').count()
    a=login(admin)
    assert 'Admin' in a.inner_text('#status')
    assert not a.locator(".day button",has_text="Giorno").count()
    click(a,"Importa scheda")
    a.fill('#draft','1|Test|1|12 / 10 / 8|60\n2|B|1|10|30\n3|C|1|10|30')
    a.check('#ok')
    click(a,'Conferma e attiva')
    sync(a)
    r=login(owner)
    assert 'Admin' not in r.inner_text('#status')
    assert r.request.get("http://127.0.0.1:4181/app.webmanifest").json()["display"] == "standalone"
    assert r.evaluate("!document.fullscreenElement")
    r.locator("nav button").nth(2).tap()
    r.wait_for_selector("main h1:text-is('Alimentazione')")
    assert r.evaluate("!document.fullscreenElement")
    click(r,'Home')
    click(r,'Giorno 1')
    click(r,'Serie completata')
    sync(r)
    r.reload()
    sync(r)
    r.get_by_text('Continua · Giorno 2',exact=True).wait_for()
    r.screenshot(path='/tmp/rosy-home.png')
    click(a,'Home')
    a.get_by_text('Continua · Giorno 2',exact=True).wait_for()
    click(r,'Altro')
    click(r,'Cambia immagine')
    r.set_input_files('#portraitEditor input[type=file]', 'public/weights-512.png')
    click(r,'Salva foto')
    sync(r)
    a.wait_for_selector('body.customPortrait')
    click(a,'Altro')
    click(a,'Ripristina immagine originale')
    sync(a)
    r.wait_for_selector('body.customPortrait',state='detached')
    assert not errors,errors
    print('Accounts and portrait sync OK')
    import io
    from reportlab.pdfgen.canvas import Canvas
    for n in [2,5,7]:
        pdf=io.BytesIO()
        c=Canvas(pdf,pagesize=(480,620))
        for day in range(1,n+1):
            c.drawString(20,580,'Giorno '+str(day))
            for x,h,v in [(20,'Esercizio','Squat'),(150,'Set x Rip','1x8'),(240,'Rec','45s'),(300,'Note','')]:
                c.drawString(x,545,h)
                c.drawString(x,515,v)
            c.showPage()
        c.save()
        click(r,'Altro')
        click(r,'Scheda allenamento')
        r.set_input_files('#file',dict(name='Test.pdf',mimeType='application/pdf',buffer=pdf.getvalue()))
        r.locator('#workout-summary b').wait_for()
        assert r.locator('#workout-summary summary').count()==n
        r.check('#ok')
        click(r,'Conferma e attiva')
        sync(r)
        click(r,'Home')
        r.set_viewport_size(dict(width=320,height=700))
        assert r.locator('.day button').count()==n
        assert '0 di '+str(n) in r.inner_text('body')
        assert r.evaluate('document.documentElement.scrollWidth <= innerWidth')
        click(r,'Giorno '+str(n))
        click(r,'Serie completata')
        sync(r)
        assert '1 di '+str(n) in r.inner_text('body')
        assert 'Continua · Giorno 1' in r.inner_text('body')
        print(n,'days PDF OK')
