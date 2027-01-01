import {
  type BufferGeometry, CanvasTexture, CircleGeometry, Color, DirectionalLight, DoubleSide, EquirectangularReflectionMapping, Group, HalfFloatType, HemisphereLight, LatheGeometry, LinearMipmapLinearFilter, type Material, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  NeutralToneMapping, type Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, RepeatWrapping, Scene, ShaderMaterial, ShadowMaterial, SplineCurve, SRGBColorSpace, type Texture, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget,
} from "three"

export type Pot = { level(v: number): void; paint(): void; coin(dir: 1 | -1, count: number): void; tilt(k: number): void; turn(angle: number): void; picture(level: number): string; dispose(): void }

const css = (name: string) => new Color(getComputedStyle(document.documentElement).getPropertyValue(name).trim())

const NOISE = `
float hash(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
  mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return noise(p)*.55+noise(p*2.1)*.28+noise(p*4.3)*.17;}
`

/** Paints the slow parts of the clay (grain, pits, smoke, brush marks) into two pictures, once. */
function bakeClay(r: WebGLRenderer, shape: BufferGeometry) {
  const bake = (out: string) => {
    const to = new WebGLRenderTarget(1024, 512, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, depthBuffer: false, wrapS: RepeatWrapping })
    to.texture.anisotropy = 4
    const m = new ShaderMaterial({
      side: DoubleSide, toneMapped: false,
      vertexShader: "varying vec3 p;void main(){p=position;gl_Position=vec4(uv*2.-1.,0.,1.);}", // the pot, unrolled flat
      fragmentShader: `varying vec3 p;${NOISE}void main(){float a=atan(p.x,p.z),big=fbm(p*1.9+3.);${out}}`,
    })
    const flat = new Mesh(shape, m)
    flat.frustumCulled = false
    const scene = new Scene()
    scene.add(flat)
    r.setRenderTarget(to)
    r.render(scene, new PerspectiveCamera())
    r.setRenderTarget(null)
    m.dispose()
    return to
  }
  return [
    // shade, relief (wheel marks, grain, pits), chalk wear, kiln smoke
    bake(`float rings=sin(p.y*62.+noise(p*3.)*5.)*.5+.5;
      gl_FragColor=vec4((.72+.5*big)*(.86+.26*fbm(p*9.)),rings*.18+fbm(p*15.)*.68-smoothstep(.77,.9,noise(p*31.))*.42,smoothstep(.6,.8,fbm(p*17.)),smoothstep(.56,.78,fbm(p*1.25+vec3(7.,1.,4.))));`),
    // sand, the unsteady hand, brush streaks, paint wear
    bake(`gl_FragColor=vec4(smoothstep(.87,.93,noise(p*46.)),(noise(vec3(p.x*3.,1.,p.z*3.))-.5)*.045+(noise(vec3(p.x*13.,5.,p.z*13.))-.5)*.014,noise(vec3(a*7.,p.y*52.,2.)),smoothstep(.68,.84,fbm(p*11.+2.)));`),
  ]
}

/** Fired clay with hand-painted bands. Everything is computed, so there is no picture to download. */
function clayMaterial([one, two]: WebGLRenderTarget[]) {
  const look = { uLevel: { value: 0.9 }, uPaint: { value: new Color("#12624f") }, uChalk: { value: new Color("#f6e8d5") }, uOne: { value: one.texture }, uTwo: { value: two.texture } }
  const m = new MeshStandardMaterial({ color: "#a5492b", roughness: 0.92, side: DoubleSide })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, look)
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vP;varying vec2 vB;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvP=position;vB=uv;")
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>
varying vec3 vP;varying vec2 vB;uniform float uLevel;uniform vec3 uPaint,uChalk;uniform sampler2D uOne,uTwo;float gPaint,gChalk,gSlot,gRelief;
float dab(vec2 d,vec2 size){return 1.-smoothstep(.82,1.08,length(d/size));}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
{
 vec3 p=vP;vec4 one=texture2D(uOne,vB),two=texture2D(uTwo,vB);float a=atan(p.x,p.z),r=length(p.xz),hand=two.y,brush=two.z;
 vec3 clay=diffuseColor.rgb*one.x;
 clay=mix(clay,clay*vec3(.42,.38,.4),one.w*.5);
 clay=mix(clay,vec3(.86,.62,.44),two.x*.28);
 clay=mix(clay,vec3(dot(clay,vec3(.35,.45,.2))),.14);
 clay*=mix(.62,1.,smoothstep(0.,.35,p.y));
 // The coin slot, cut in the front of the shoulder. Below zero is inside.
 vec2 q=abs(vec2(p.x,(p.y-1.71)*1.55))-vec2(.27,.018);
 gSlot=p.z>0.?1.:length(max(q,0.))+min(max(q.x,q.y),0.)-.02+(one.y-.4)*.008;
 float edge=uLevel+hand;
 gPaint=(1.-smoothstep(-.007,.007,p.y-edge))*(1.-two.w*.55);
 // A lime-wash line, then fingertip dots and leaves above the paint.
 float line=1.-smoothstep(.013,.021,abs(p.y-edge-.03));
 float cell=6.28318/18.,t=a/cell,c=(fract(t)-.5)*cell*r,j=fract(sin(floor(t)*78.2)*43.7)*.018-.009;
 float dots=dab(vec2(c+j,p.y-edge-.125-j),vec2(.036,.034));
 float leaf=dab(vec2((fract(t+.5)-.5)*cell*r,p.y-edge-.165),vec2(.021,.062+j));
 float neck=1.-smoothstep(.011,.018,abs(p.y-1.93-hand*.5));
 gChalk=clamp(max(max(line,neck),max(dots,leaf)*smoothstep(.16,.3,r)),0.,1.)*(.97-.5*one.z);
 gChalk*=smoothstep(.045,.06,gSlot);gPaint*=smoothstep(.0,.03,gSlot);
 vec3 col=mix(clay,uPaint*(.72+.34*brush+.2*one.x),gPaint);
 diffuseColor.rgb=mix(col,uChalk*(.84+.18*brush),gChalk);
 diffuseColor.rgb*=mix(.55,1.,smoothstep(.008,.075,gSlot));
 diffuseColor.rgb=mix(vec3(.012,.004,.002),diffuseColor.rgb,smoothstep(-.006,.006,gSlot));
 float lip=(gSlot-.032)/.02;
 gRelief=one.y*.01+(gPaint+gChalk)*.0028+.02*exp(-lip*lip)-.05*(1.-smoothstep(-.012,.012,gSlot));
}`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=mix(1.,roughness-gPaint*.16,step(0.,gSlot));")
      .replace("#include <normal_fragment_maps>", `{
 vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);vec2 d=vec2(dFdx(gRelief),dFdy(gRelief));
 vec3 r1=cross(sy,normal),r2=cross(normal,sx);float det=dot(sx,r1)*faceDirection;
 normal=normalize(abs(det)*normal-sign(det)*(d.x*r1+d.y*r2));
}`)
  }
  return { m, look }
}

/** A struck coin: raised rim, milled edge and a rupee sign. */
function coinMaker(shine: Texture) {
  const gold = new MeshStandardMaterial({ color: "#e0a030", metalness: 0.9, roughness: 0.32, envMap: shine })
  const side = new LatheGeometry([[0, 0.02], [0.175, 0.02], [0.186, 0.028], [0.214, 0.028], [0.23, 0.019], [0.23, -0.019], [0.214, -0.028], [0.186, -0.028], [0.175, -0.02], [0, -0.02]].map(([x, y]) => new Vector2(x, y)), 72)
  const pos = side.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i)
    if (Math.hypot(x, z) > 0.225 && Math.round((Math.atan2(x, z) / (Math.PI * 2)) * 72) % 2) pos.setXYZ(i, x * 0.975, pos.getY(i), z * 0.975)
  }
  side.computeVertexNormals()
  const c = document.createElement("canvas")
  c.width = c.height = 256
  const x = c.getContext("2d")!
  x.fillStyle = "#000"
  x.fillRect(0, 0, 256, 256)
  x.fillStyle = x.strokeStyle = "#fff"
  x.filter = "blur(1.5px)"
  x.font = '700 150px "Anek Latin Variable", sans-serif'
  x.textAlign = "center"
  x.textBaseline = "middle"
  x.fillText("₹", 128, 138)
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2
    x.beginPath()
    x.arc(128 + Math.cos(a) * 112, 128 + Math.sin(a) * 112, 4, 0, 7)
    x.fill()
  }
  const stamp = new CanvasTexture(c)
  const face = new MeshStandardMaterial({ color: "#e0a030", metalness: 0.9, roughness: 0.36, envMap: shine, bumpMap: stamp, bumpScale: 5 })
  const disc = new CircleGeometry(0.175, 48)
  return () => {
    const coin = new Group()
    for (const [g, m, y, turn] of [[side, gold, 0, 0], [disc, face, 0.0205, -1], [disc, face, -0.0205, 1]] as [BufferGeometry, Material, number, number][]) {
      const part = new Mesh(g, m)
      part.position.y = y
      part.rotation.x = (turn * Math.PI) / 2
      part.castShadow = !turn
      part.receiveShadow = true
      coin.add(part)
    }
    return coin
  }
}

/** The clay pot on Home. Draws only while something moves. Throws when WebGL is missing. */
export function createPot(el: HTMLElement, still: boolean): Pot {
  const r = new WebGLRenderer({ antialias: true, alpha: true })
  r.shadowMap.enabled = true
  r.shadowMap.type = PCFShadowMap
  r.toneMapping = NeutralToneMapping
  r.setPixelRatio(Math.min(devicePixelRatio, 2))
  const scene = new Scene()
  const cam = new PerspectiveCamera(30, 1, 0.1, 50)
  cam.position.set(0, 2.7, 7.6)
  cam.lookAt(0, 1.3, 0)
  // A bright window and a warm floor, for the coins to reflect. The clay is matt and does not need it.
  const view = document.createElement("canvas")
  view.width = 128
  view.height = 64
  const art = view.getContext("2d")!
  const sky = art.createLinearGradient(0, 0, 0, 64)
  for (const [at, c] of [[0, "#fff"], [0.42, "#e9d9bf"], [0.55, "#7a4a25"], [1, "#2c1408"]] as [number, string][]) sky.addColorStop(at, c)
  art.fillStyle = sky
  art.fillRect(0, 0, 128, 64)
  art.fillStyle = "#fff"
  art.fillRect(20, 8, 22, 20)
  const seen = new CanvasTexture(view)
  seen.mapping = EquirectangularReflectionMapping
  seen.colorSpace = SRGBColorSpace
  const pm = new PMREMGenerator(r)
  const room = pm.fromEquirectangular(seen)
  pm.dispose()
  scene.add(new HemisphereLight(0xffffff, 0xb9937a, 2))
  const sun = new DirectionalLight(0xfff4e6, 2.7)
  sun.position.set(-3.4, 6, 4)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.normalBias = 0.05
  sun.shadow.radius = 4
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 5, bottom: -3 })
  scene.add(sun)

  const add = (to: Object3D, g: BufferGeometry, m: Material) => {
    const x = new Mesh(g, m)
    x.castShadow = x.receiveShadow = true
    to.add(x)
    return x
  }
  const floor = new Mesh(new PlaneGeometry(40, 40), new ShadowMaterial({ opacity: 0.3 }))
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  scene.add(floor)

  // Soft dark patch where the pot touches the floor.
  const ground = document.createElement("canvas")
  ground.width = ground.height = 128
  const pen = ground.getContext("2d")!
  const fade = pen.createRadialGradient(64, 64, 14, 64, 64, 62)
  fade.addColorStop(0, "rgba(40,12,4,.62)")
  fade.addColorStop(0.45, "rgba(40,12,4,.3)")
  fade.addColorStop(1, "rgba(40,12,4,0)")
  pen.fillStyle = fade
  pen.fillRect(0, 0, 128, 128)
  const contact = new Mesh(new PlaneGeometry(3.1, 3.1), new MeshBasicMaterial({ map: new CanvasTexture(ground), transparent: true, depthWrite: false, toneMapped: false }))
  contact.rotation.x = -Math.PI / 2
  contact.position.y = 0.004
  scene.add(contact)

  const pot = new Group()
  scene.add(pot)
  const outline = new SplineCurve(
    [[0.02, 0], [0.6, 0], [0.7, 0.03], [1.03, 0.32], [1.25, 0.86], [1.15, 1.38], [0.82, 1.76], [0.42, 1.97], [0.2, 2.07], [0.155, 2.16], [0.2, 2.27], [0.21, 2.35], [0.13, 2.45], [0.01, 2.48]].map(([x, y]) => new Vector2(x, y)),
  ).getPoints(84)
  const shape = new LatheGeometry(outline, 96)
  // Thrown by hand, so never perfectly round.
  const v = shape.attributes.position
  for (let i = 0; i < v.count; i++) {
    const x = v.getX(i), y = v.getY(i), z = v.getZ(i), a = Math.atan2(x, z)
    const k = 1 + 0.009 * Math.sin(a * 2 + 0.7 + y) + 0.005 * Math.sin(a * 3 + y * 2.3)
    v.setXYZ(i, x * k, y, z * k)
  }
  shape.computeVertexNormals()
  // The seam of the lathe would show as a line.
  const nv = shape.attributes.normal, row = outline.length
  for (let i = 0; i < row; i++) nv.setXYZ(96 * row + i, nv.getX(i), nv.getY(i), nv.getZ(i))
  const baked = bakeClay(r, shape)
  const { m: body, look } = clayMaterial(baked)
  const jar = add(pot, shape, body)
  jar.rotation.y = Math.PI // seam to the back

  const newCoin = coinMaker(room.texture)
  const scattered: Group[] = []
  for (const [x, y, z, tilt, turn] of [[-1.5, 0.03, 0.75, 0, 0.4], [-1.43, 0.087, 0.79, 0.03, 2.1], [1.46, 0.03, 0.95, 0, 1.2], [1.3, 0.155, 0.62, 1.02, 0]]) {
    const coin = newCoin()
    coin.position.set(x, y, z)
    coin.rotation.set(tilt, turn, 0)
    scene.add(coin)
    scattered.push(coin)
  }

  let level = 0.5, target = 0.5, speed = 0, spin = 0, drag: number | null = null, running = 0, last = 0, moved = 0
  // Fired clay does not squash: it rocks on its base, and leans as the page moves. Both are damped springs.
  let rock = 0, rocking = 0, lean = 0, leaning = 0, leanTo = 0, face: number | null = null
  let coins: { m: Group; dir: number; wait: number; turn: number; v: Vector3; out?: boolean; rest?: number }[] = []

  const setLevel = () => {
    look.uLevel.value = 0.14 + level * 1.34
  }
  const size = () => {
    const w = el.clientWidth, h = el.clientHeight, head = h - 270
    if (!w || !h) return
    r.setSize(w, h, false)
    cam.aspect = w / 270
    cam.setViewOffset(w, 270, 0, -head, w, h)
    r.render(scene, cam)
  }
  // Slower phones get fewer pixels while it moves, and a sharp picture when it rests.
  const sharp = r.getPixelRatio()
  let moving = sharp, slow = 0
  const pixels = (x: number) => {
    if (r.getPixelRatio() === x) return
    r.setPixelRatio(x)
    size()
  }
  const ease = (ms: number) => {
    slow = ms > 30 ? slow + 1 : Math.max(0, slow - 1)
    if (slow < 10 || moving <= 0.75) return
    slow = 0
    pixels((moving *= 0.75))
  }
  const tick = (now: number) => {
    if (last) ease(now - last)
    const dt = last ? Math.min(0.033, (now - last) / 1000) : 0.016
    last = now
    let on = drag != null || coins.length > 0
    if (still) level = target
    else {
      speed += ((target - level) * 70 - speed * 11) * dt
      level += speed * dt
      if (Math.abs(target - level) > 0.0008 || Math.abs(speed) > 0.002) on = true
      else level = target
    }
    level = Math.max(0, Math.min(1, level))
    setLevel()
    coins = coins.filter((c) => {
      c.wait -= dt
      if (c.wait > 0) return true
      const at = c.m.position
      c.m.visible = true
      if (c.rest != null) {
        // Lies still for a moment, then it is gone: this money is spent.
        c.rest -= dt
        c.m.rotation.x *= Math.exp(-14 * dt)
        c.m.rotation.z *= Math.exp(-14 * dt)
        if (c.rest < 0.25) c.m.scale.setScalar(Math.max(0.001, c.rest / 0.25))
        if (c.rest > 0) return true
        scene.remove(c.m)
        return false
      }
      c.v.y -= 9.8 * dt
      at.addScaledVector(c.v, dt)
      c.m.rotation.x += c.turn * dt
      c.m.rotation.z += c.turn * 0.6 * dt
      if (c.dir < 0) {
        if (!c.out) {
          c.out = true
          rocking += c.v.x > 0 ? -0.5 : 0.5
        }
        if (at.y < 0.04 && c.v.y < 0) {
          // Each bounce on the floor keeps some of the speed and less of the spin.
          at.y = 0.04
          c.v.set(c.v.x * 0.55, c.v.y * -0.4, c.v.z * 0.55)
          c.turn *= 0.45
          if (c.v.y < 0.45) {
            c.rest = 1.1
            c.m.rotation.x = ((c.m.rotation.x + Math.PI / 2) % Math.PI) - Math.PI / 2
            c.m.rotation.z = ((c.m.rotation.z + Math.PI / 2) % Math.PI) - Math.PI / 2
          }
        }
        return true
      }
      if (at.y >= 1.8) return true
      scene.remove(c.m)
      rocking += at.x > 0 ? 0.75 : -0.75
      return false
    })
    if (Math.abs(rock) > 0.0004 || Math.abs(rocking) > 0.004) {
      rocking += (-190 * rock - 5.2 * rocking) * dt
      rock += rocking * dt
      on = true
    } else rock = rocking = 0
    pot.rotation.z = rock
    pot.position.y = Math.abs(Math.sin(rock)) * 0.62 // it tips over the edge of its base, never into the floor
    if (Math.abs(leanTo - lean) > 0.0006 || Math.abs(leaning) > 0.004) {
      leaning += ((leanTo - lean) * 90 - leaning * 11) * dt
      lean += leaning * dt
      on = true
    } else lean = leanTo
    pot.rotation.x = -lean * 0.3
    if (face != null) {
      const gap = face - pot.rotation.y
      pot.rotation.y += gap * (1 - Math.exp(-11 * dt))
      if (Math.abs(gap) > 0.002) on = true
      else if (coins.length === 0) face = null
    } else if (drag == null && Math.abs(spin) > 0.02) {
      pot.rotation.y += spin * dt
      spin *= Math.exp(-2.2 * dt)
      on = true
    }
    if (!on) pixels(sharp)
    r.render(scene, cam)
    running = on ? requestAnimationFrame(tick) : 0
  }
  const go = () => {
    if (running) return
    last = 0
    pixels(moving)
    running = requestAnimationFrame(tick)
  }

  el.onpointerdown = (e) => {
    drag = e.clientX
    moved = e.timeStamp
    face = null
    spin = 0
    el.setPointerCapture(e.pointerId)
    go()
  }
  el.onpointermove = (e) => {
    if (drag == null) return
    const by = (e.clientX - drag) * 0.011, dt = Math.max(0.004, (e.timeStamp - moved) / 1000)
    pot.rotation.y += by
    spin = Math.max(-14, Math.min(14, spin * 0.4 + (by / dt) * 0.6))
    drag = e.clientX
    moved = e.timeStamp
  }
  el.onpointerup = el.onpointercancel = (e) => {
    drag = null
    if (still || e.timeStamp - moved > 90) spin = 0 // held still before letting go
    go()
  }
  const watch = new ResizeObserver(size)
  watch.observe(el)
  setLevel()
  size()
  el.append(r.domElement)

  return {
    level(v) {
      target = v
      go()
    },
    paint() {
      body.color.copy(css("--clay"))
      look.uPaint.value.copy(css("--paint"))
      // A pale pot is decorated in red earth, a red one in lime wash.
      const c = body.color
      look.uChalk.value.set(c.r + c.g + c.b > 1.6 ? "#9c3f24" : "#f6e8d5")
      go()
    },
    tilt(k) {
      if (still || k === leanTo) return
      leanTo = k
      go()
    },
    turn(angle) {
      if (still || drag != null) return
      face = angle
      go()
    },
    coin(dir, count) {
      if (still) return
      // Bring the slot round to the front first, the short way.
      const full = Math.PI * 2
      face = Math.round(pot.rotation.y / full) * full
      spin = 0
      const first = Math.min(0.35, Math.abs(face - pot.rotation.y) * 0.2)
      for (let i = 0; i < count; i++) {
        const m = newCoin()
        m.visible = false
        m.rotation.z = Math.PI / 2
        m.position.set(dir > 0 ? (i % 2 ? -0.08 : 0.08) * i : 0, dir > 0 ? 4.3 : 1.95, dir > 0 ? 0.82 : 0.95)
        scene.add(m)
        coins.push({ m, dir, wait: first + i * 0.13, turn: dir > 0 ? 0 : 8 + i * 1.3, v: dir > 0 ? new Vector3(0, -1, 0) : new Vector3((i % 2 ? -1 : 1) * (0.75 + 0.2 * i), 3.1 + 0.3 * i, 0.5 + 0.1 * i) })
      }
      go()
    },
    /** The pot alone, painted up to `v`, as a picture with a clear background. */
    picture(v) {
      const kept = { level, y: pot.rotation.y, x: pot.rotation.x, ratio: r.getPixelRatio() }
      level = Math.max(0, Math.min(1, v))
      setLevel()
      pot.rotation.set(0, 0, 0)
      for (const c of [...scattered, ...coins.map((c) => c.m)]) c.visible = false
      r.setPixelRatio(2)
      r.setSize(230, 270, false)
      cam.clearViewOffset()
      cam.aspect = 230 / 270
      cam.updateProjectionMatrix()
      r.render(scene, cam)
      const out = document.createElement("canvas")
      out.width = 460
      out.height = 460
      const x = out.getContext("2d")!
      x.drawImage(r.domElement, 0, 80, 460, 460, 0, 0, 460, 460)
      // The shadow would end in a hard line at the sides.
      x.globalCompositeOperation = "destination-in"
      const soft = x.createLinearGradient(0, 0, 460, 0)
      for (const [at, a] of [[0, 0], [0.12, 1], [0.84, 1], [1, 0]]) soft.addColorStop(at, `rgba(0,0,0,${a})`)
      x.fillStyle = soft
      x.fillRect(0, 0, 460, 460)
      level = kept.level
      setLevel()
      pot.rotation.set(kept.x, kept.y, rock)
      for (const c of scattered) c.visible = true
      r.setPixelRatio(kept.ratio)
      size()
      return out.toDataURL("image/webp", 0.9)
    },
    dispose() {
      cancelAnimationFrame(running)
      watch.disconnect()
      el.onpointerdown = el.onpointermove = el.onpointerup = el.onpointercancel = null
      scene.traverse((x) => {
        if (x instanceof Mesh) {
          x.geometry.dispose()
          ;(x.material as Material).dispose()
        }
      })
      room.dispose()
      baked.forEach((x) => x.dispose())
      r.dispose()
      r.forceContextLoss()
      r.domElement.remove()
    },
  }
}
