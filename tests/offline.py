"""Verify the standalone build with no access to the original asset files."""
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=shutil.which('chromium'), args=['--enable-unsafe-swiftshader']
    )
    page = browser.new_page(viewport=dict(width=1056, height=640))
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
    page.add_init_script("""
        window.played=[];
        const start=AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start=function(...args){
          if(this.buffer.duration>10)played.push([this.buffer.duration,this.buffer.numberOfChannels]);
          return start.apply(this,args)
        }
    """)
    page.set_default_timeout(120000)
    path = Path('dist/ASTRAL-VANGUARD.html')
    target = 'http://localhost/ASTRAL-VANGUARD.html'

    def intercept(route):
        if route.request.url == target:
            route.fulfill(path=path, content_type='text/html; charset=utf-8')
        else:
            errors.append(route.request.url)
            route.abort()

    page.route('**/*', intercept)
    page.goto(target)

    def click(text):
        page.get_by_text(text).first.click()
        print(text, flush=True)

    click('データベース')
    page.wait_for_function('played.length>0', polling=200)
    for i in range(1, 6):
        page.locator('.jukebox button').nth(i).click()
        page.wait_for_function('played.length>'+str(i), polling=200)
    tracks = page.evaluate('played')
    print(tracks)
    assert len(tracks) == 6 and all(channels == 2 for _, channels in tracks)
    click('3D機体ビューア')
    page.mouse.move(300,300)
    page.mouse.down()
    page.mouse.move(230,410)
    page.mouse.up()
    page.mouse.wheel(0,-80)
    click('視点を戻す')
    click('前の機体')
    assert '34' in page.locator('.viewer header').inner_text()
    click('次の機体')
    assert 'AV' in page.locator('.viewer h3').inner_text()
    click('大型機')
    assert '大型反応' in page.locator('.viewer h3').inner_text()
    click('戻る')
    click('戻る')
    click('スクランブル')
    click('緊急出撃')
    page.keyboard.down('j')
    page.keyboard.press('q')
    page.wait_for_timeout(1800)
    page.keyboard.up('j')
    page.keyboard.press('Escape')
    click('フォトモード')
    assert page.locator('.subject').count() == 0
    with page.expect_download(timeout=180000) as capture:
        click('PNG 保存')
    with capture.value.path().open('rb') as png:
        assert png.read(8) == b'\x89PNG\r\n\x1a\n'
    page.keyboard.press('Escape')
    click('戦闘再開')
    page.keyboard.press('Escape')
    click('タイトルへ撤退')
    click('ニューゲーム')
    click('NORMAL')
    click('スキップ')
    click('出撃')
    page.keyboard.press('Escape')
    click('銀河マップへ撤退')
    click('格納庫')
    assert page.locator('h2').first.text_content() == '格納庫'
    assert not errors, errors
    print("Offline navigation and stereo playback OK")
    browser.close()
