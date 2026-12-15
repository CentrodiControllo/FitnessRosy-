from playwright.sync_api import sync_playwright
import re
owner='9RufQ5FxofYf2CWvrD6ZElKdFbf2'
admin='qJaf9icrnfSF2wbpJsXzB6zz1LR2'
errors=[]
def click(p,label):
    p.get_by_text(label,exact=True).first.click()
    p.wait_for_timeout(200)
def login(uid):
    p=b.new_page(viewport=dict(width=390,height=844),service_workers='block')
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
    click(a,'Giorno 1')
    a.fill('#draft','1|Test|1|12 / 10 / 8|60\n2|B|1|10|30\n3|C|1|10|30')
    a.check('#ok')
    click(a,'Conferma e attiva')
    sync(a)
    r=login(owner)
    assert 'Admin' not in r.inner_text('#status')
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
