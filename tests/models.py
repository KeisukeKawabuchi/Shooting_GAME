"""Validate every mesh and trail buffer in a browser with the Vite server running."""
import shutil
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=shutil.which("chromium"), args=["--enable-unsafe-swiftshader"]
    )
    page = browser.new_page(viewport=dict(width=640, height=360))
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
    page.add_init_script("window.requestAnimationFrame = () => 1")
    def expose_scene(route):
        response = route.fetch()
        route.fulfill(response=response, body=response.text() +
                      '\nexport const hasDisplayModel = () => !!exhibit?.parent; export const sunState=()=>[renderer.shadowMap.enabled,scene.children.find(m=>m.isDirectionalLight).shadow.map?.width||0];')
    page.route('**/graphics.js*', expose_scene)
    page.goto('http://localhost:5173')
    stats = page.evaluate("""async () => {
        const {fighter}=await import('/fighter.js')
        const {articulate,foe,flagship,weakPoint}=await import('/noctis.js')
        const {fresh}=await import('/data.js')
        const {Flight}=await import('/combat.js')
        const {trails}=await import('/trails.js')
        let models=0, vertices=0, shots=0
        const check=(group)=>{
            group.traverse(m=>{
                if(!m.isMesh)return
                const {attributes, index}=m.geometry
                const size=attributes.position.count
                if(index?.array.some(i=>i>=size))throw Error('out-of-range geometry index')
                for(const [key,attr] of Object.entries(attributes)){
                    if(attr.count!==size||!attr.array.every(Number.isFinite))throw Error('invalid '+key)
                }
                if(m.material.map&&!attributes.uv)throw Error('missing UVs')
                vertices+=size
            })
            models++
        }
        for(let i=0;i<18;i++){
            const model=foe(i)
            if(model.levels.length!==2)throw Error('missing LOD')
            check(model)
        }
        for(let i=0;i<12;i++)for(let j=0;j<(i===11?4:2);j++){
            const g=flagship(i,j)
            articulate(g,8.56)
            check(g)
        }
        for(const b of [false,true])check(weakPoint(b))
        let pool
        const fx=trails({add:(mesh)=>{pool=mesh}})
        for(let variant=0;variant<2;variant++)for(let i=0;i<7;i++){
            const s=fresh()
            s.ship=variant
            s.eq=[i,i%5,0]
            const model=fighter(s)
            check(model)
            const f=new Flight(s,0,'',null,(type,p)=>fx.burst(type,p))
            f.spawn('enemy',7,3,45,1,10000,{kind:0})
            for(let t=0;t<135;t++){
                f.attack(1/60,{10:true,11:true,12:t>45&&t<108})
                f.projectiles(1/60,1/60)
                fx.draw(f,model,1/60,variant)
                if(!pool.instanceMatrix.array.subarray(0,16*pool.count).every(Number.isFinite)){
                    throw Error('invalid streak data')
                }
                if(t===0&&!pool.count)throw Error('no trails')
                f.move(1/60,{4:t<86,3:t<54})
                model.position.set(f.p.x,f.p.y,-f.p.z)
                model.rotation.z=f.p.bank
            }
            shots+=f.r.shots
            fx.reset()
            if(pool.count)throw Error('trails still visible')
        }
        const {coast}=await import('/minerals.js')
        const terrain=coast()
        const {position,normal}=terrain.geometry.attributes
        const stride=terrain.geometry.parameters.widthSegments+1
        for(let i=0;i<stride;i++){
            const j=position.count-stride+i
            if(Math.abs(position.getY(i)-position.getY(j))>1e-5)throw Error('terrain gap')
            for(const axis of ['getX','getY','getZ']){
                if(Math.abs(normal[axis](i)-normal[axis](j))>1e-5)throw Error('lighting seam')
            }
        }
        const {menu,battle,hasDisplayModel,sunState}=await import('/graphics.js')
        const save=fresh()
        save.settings.quality=0
        menu(save,0,true,[0,0],19)
        if(!hasDisplayModel())throw Error('no display model')
        battle(new Flight(save,0),0)
        if(hasDisplayModel())throw Error('viewer model leaked into combat')
        const flight=new Flight(save,0)
        flight.hit(4)
        for(const q of [1,2,3,0,3,2]){
            save.settings.quality=q
            battle(flight,1/60)
            const [shadow,size]=sunState()
            if(shadow!==(q>=2)||size!==[0,0,1024,2048][q])throw Error('shadow map at preset '+q)
        }
        return {models,vertices,shots}
    }""")
    assert stats['models'] == 60
    assert not errors, errors
    print(stats, 'Terrain seams and shadow presets OK')
    browser.close()
