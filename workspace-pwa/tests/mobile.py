from playwright.sync_api import sync_playwright
import time,os
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROME','/usr/bin/chromium'),args=['--no-sandbox'])
 c=b.new_context(viewport={'width':360,'height':800},is_mobile=True,has_touch=True,accept_downloads=True)
 p=c.new_page()
 p.set_default_timeout(2600)
 errors=[]
 p.on('pageerror',lambda e: errors.append(str(e)))
 p.on('dialog',lambda dialog:dialog.accept())
 p.on('console',lambda msg:print(msg.text) if msg.type=='error' else None)
 def click(k):p.locator('[data-a="'+k+'"]').first.click()
 def field(k):return p.locator('dialog [name="'+k+'"]')
 def submit():
  p.locator('dialog [type=submit]').click()
  p.locator('dialog[open]').wait_for(state='hidden')
 def check():
  assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"),p.locator('body').inner_text()[:100]
 def start():
  p.goto('http://127.0.0.1:8112/')
  p.wait_for_selector('nav')
 start()
 p.screenshot(path='/workspace/screenshots/home.png')
 try:
  for w in [320,360,390,430]:
   p.set_viewport_size({'width':w,'height':800})
   for k in ['home','projects','tasks','agents','more','channels','drive','reports','settings','events','alerts','finances','files','history','archive','search']:
    if k not in ['home','projects','tasks','agents','more','search','alerts']:click('go:more')
    click('go:'+k);check()
  print('64 screen checks')
  click('go:more');click('go:ports');click('port:create');p.wait_for_selector('text=GROK-BOT-TEST');check()
  p.locator('summary').click();click('port:issue');p.wait_for_selector('#secretControls');check();click('port:revoke');p.wait_for_selector('text=Няма валиден достъп')
  click('go:home')
  p.set_viewport_size({'width':360,'height':780})
  click('go:projects');click('new:projects')
  field('title').fill('QA Mobile');field('status').select_option('Активен');submit()
  click('edit');field('category').fill('Test');submit()
  click('new:tasks');field('title').fill('Test <script>x</script>');field('agent').select_option('bot');field('due').fill('2026-12-12');submit()
  click('go:tasks');click('mode:board')
  p.locator('article').filter(has_text='Test <script>').locator('select').select_option('Готова')
  p.wait_for_selector('text=Готова · 1')
  click('go:projects');p.get_by_text('QA Mobile',exact=True).last.click()
  assert '100%' in p.locator('body').inner_text()
  click('go:search');p.fill('#q','<script>');assert p.locator('article').count()==1
  click('go:more');click('go:channels');click('general');submit()
  p.fill('#send textarea','test @QA');p.locator('#send button[type=submit]').click();p.wait_for_selector('[data-a^="reply:"]')
  p.locator('[data-a^="reply:"]').first.click();p.fill('#send textarea','reply');p.locator('#send button[type=submit]').click();p.wait_for_selector('article blockquote')
  p.locator('[data-a^="convert:"]').first.click();submit()
  click('go:more');click('go:finances');click('new:finances')
  field('title').fill('Test EUR');field('amount').fill('12,34');field('status').select_option('Платено');submit()
  click('go:finances');assert '12,34' in p.locator('body').inner_text()
  click('go:more');click('go:events')
  with p.expect_download() as a:click('ics')
  assert 'BEGIN:VEVENT' in open(a.value.path()).read()
  click('go:more');click('go:settings')
  click('language');assert 'Home' in p.locator('nav').inner_text();click('language')
  with p.expect_download() as a:click('json')
  p.locator('#import').set_input_files({'name':'test.json','mimeType':'application/json','buffer':open(a.value.path(),'rb').read()})
  p.wait_for_selector('dialog[open]');assert 'Нови · 0' in p.locator('dialog').inner_text();click('cancel')
  click('prior');p.wait_for_selector('dialog[open]');click('cancel')
  click('go:projects');p.get_by_text('QA Mobile',exact=True).last.click()
  click('toggle');click('go:more');click('go:archive');p.get_by_text('QA Mobile',exact=True).first.click();click('toggle')
  click('go:more');click('go:settings');click('prior');p.wait_for_selector('dialog[open]');click('apply');p.locator('dialog[open]').wait_for(state='hidden')
  click('go:more');click('go:archive');assert 'QA Mobile' in p.locator('body').inner_text()
  click('go:more');click('go:drive');click('sync');p.wait_for_selector('text=Липсва OAuth')
  p.reload();p.wait_for_selector('nav')
  p.evaluate('navigator.serviceWorker.ready.then(()=>true)')
  assert p.evaluate('caches.keys().then(async ks=>Promise.all(ks.map(async k=>(await (await caches.open(k)).keys()).map(x=>x.url))))')==[['http://127.0.0.1:8112/offline.html']]
  c.set_offline(True);p.reload();p.wait_for_selector('text=Няма интернет')
  assert not errors,errors
  print('Mobile workflows passed')
 except:
  print(errors,p.locator('body').inner_text()[-450:]);raise
 finally:b.close()
