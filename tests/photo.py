"""Exercise the live photo camera and 4K export on the Vite server."""
import os
import shutil
import struct
from pathlib import Path

from playwright.sync_api import sync_playwright


def expose(route):
    response = route.fetch()
    route.fulfill(response=response, body=response.text()+"""
        window.go=label=>[...document.querySelectorAll('button')]
          .find(b=>b.textContent.includes(label)).click()
        window.enter=()=>{
          s.settings.quality=3
          c=0
          mode='rush'
          start()
          for(let i=0;i<240;i++) f.tick(1/60,{2:i<32,1:i<6,10:i>216})
          battle(f,.016)
          pause()
          go('フォトモード')
          window.clock=()=>f.clock
          window.camera=()=>({...pose})
          window.render=()=>loop(performance.now())
          render()
        }
    """)


with sync_playwright() as p:
    browser=p.chromium.launch(
        executable_path=shutil.which('chromium'), args=['--enable-unsafe-swiftshader']
    )
    page=browser.new_page(viewport=dict(width=1152, height=648), accept_downloads=True)
    page.set_default_timeout(180000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda e:errors.append(e.text) if e.type=='error' else None)
    page.route("**/main.js*",expose)
    page.add_init_script('window.requestAnimationFrame=fn=>1')
    page.goto('http://localhost:5173')
    page.wait_for_function('!!window.enter',polling=100)
    page.evaluate('enter()')
    t=page.evaluate('clock()')
    page.keyboard.press('h')
    assert page.locator('.photo-tools').is_hidden()
    page.keyboard.press('h')
    assert page.locator('.photo-tools').is_visible()

    def save_png(subject):
        before=page.evaluate('[view.width,view.height]')
        with page.expect_download() as info:
            page.evaluate('go("PNG 保存")')
        data=info.value.path().read_bytes()
        assert data[:8]==b'\x89PNG\r\n\x1a\n'
        assert struct.unpack('>II',data[16:24])==(3840,2160)
        assert page.evaluate('[view.width,view.height]')==before
        if os.getenv('PHOTO_DIR'):
            info.value.save_as(Path(os.environ['PHOTO_DIR']) / (subject+'.png'))
        print('4K capture OK',subject,len(data))

    save_png('Vanguard')
    page.evaluate('go("ボスを見る");render()')
    assert page.evaluate('camera().boss')
    save_png('Raven')
    page.evaluate('go("背景ぼかし");render()')
    angle=page.evaluate('camera().yaw')
    page.mouse.move(358,325)
    page.mouse.down()
    page.mouse.move(284,245)
    page.mouse.up()
    page.mouse.wheel(0,-103)
    page.wait_for_function('camera().zoom>1',polling=100)
    page.evaluate('render()')
    cam=page.evaluate('camera()')
    assert cam['yaw']!=angle and not cam['focus']
    assert page.evaluate('clock()')==t
    page.keyboard.press('Escape')
    page.evaluate('go("戦闘再開");render()')
    assert page.evaluate('clock()')>t
    assert not errors,errors
    print('Photo orbit, freeze, restore, resume OK')
    browser.close()
