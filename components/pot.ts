import {
  BoxGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, Group, HemisphereLight, LatheGeometry, type Material, Mesh, MeshStandardMaterial,
  PCFShadowMap, PerspectiveCamera, Plane, PlaneGeometry, Scene, ShadowMaterial, SphereGeometry, SplineCurve, TorusGeometry, Vector2, Vector3, WebGLRenderer,
  type BufferGeometry, type Object3D,
} from "three"

export type Pot = { level(v: number): void; paint(): void; coin(dir: 1 | -1, count: number): void; tilt(k: number): void; dispose(): void }

const css = (name: string) => new Color(getComputedStyle(document.documentElement).getPropertyValue(name).trim())

/** The clay pot on Home. Draws only while something moves. Throws when WebGL is missing. */
export function createPot(el: HTMLElement, still: boolean): Pot {
  const r = new WebGLRenderer({ antialias: true, alpha: true })
  r.shadowMap.enabled = true
  r.shadowMap.type = PCFShadowMap
  r.localClippingEnabled = true
  r.setPixelRatio(Math.min(devicePixelRatio, 2))
  const scene = new Scene()
  const cam = new PerspectiveCamera(30, 1, 0.1, 50)
  cam.position.set(0, 2.7, 7.6)
  cam.lookAt(0, 1.3, 0)
  scene.add(new HemisphereLight(0xffffff, 0xc79a80, 2.2))
  const sun = new DirectionalLight(0xfff3e2, 2.9)
  sun.position.set(-3.4, 6, 4)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.normalBias = 0.05
  sun.shadow.radius = 4
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 5, bottom: -3 })
  scene.add(sun)

  const mat = (c: string, o = {}) => new MeshStandardMaterial({ color: c, roughness: 0.82, ...o })
  const add = (to: Object3D, g: BufferGeometry, m: Material) => {
    const x = new Mesh(g, m)
    x.castShadow = x.receiveShadow = true
    to.add(x)
    return x
  }
  const floor = new Mesh(new PlaneGeometry(40, 40), new ShadowMaterial({ opacity: 0.24 }))
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  scene.add(floor)

  const pot = new Group()
  scene.add(pot)
  const outline = new SplineCurve(
    [[0.02, 0], [0.62, 0], [1, 0.28], [1.26, 0.86], [1.13, 1.44], [0.74, 1.84], [0.3, 2.04], [0.17, 2.17], [0.23, 2.33], [0.13, 2.45], [0.01, 2.48]].map(([x, y]) => new Vector2(x, y)),
  ).getPoints(90)
  const radius = (y: number) => {
    for (let i = 10; i < outline.length; i++) {
      const a = outline[i - 1], b = outline[i]
      if (b.y >= y) return a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y || 1)
    }
    return 0
  }
  const body = mat("#a23a22", { side: DoubleSide })
  add(pot, new LatheGeometry(outline, 80), body)
  const cut = new Plane(new Vector3(0, -1, 0), 0.9)
  const coat = mat("#12624f", { clippingPlanes: [cut], roughness: 0.7 })
  add(pot, new LatheGeometry(outline.slice(3).map((p) => new Vector2(p.x + 0.006, p.y)), 80), coat).castShadow = false
  const chalk = mat("#fff4e6")
  const rim = add(pot, new TorusGeometry(1, 0.02, 10, 90), chalk)
  rim.rotation.x = Math.PI / 2
  const dot = new SphereGeometry(0.05, 14, 10)
  const dots = Array.from({ length: 22 }, () => add(pot, dot, chalk))
  const slot = add(pot, new BoxGeometry(0.62, 0.07, 0.12), mat("#2f0f07"))
  slot.position.set(0, 1.77, 0.8)
  slot.rotation.x = 0.75
  const coinShape = new CylinderGeometry(0.23, 0.23, 0.05, 40)
  const gold = mat("#f0a31c", { metalness: 0.25, roughness: 0.4 })
  for (const p of [[-1.45, 0.03, 0.7], [-1.42, 0.08, 0.72], [1.42, 0.03, 0.9]]) add(scene, coinShape, gold).position.set(p[0], p[1], p[2])

  let level = 0.5, target = 0.5, speed = 0, spin = 0, drag: number | null = null, running = 0, last = 0, wobble = 0
  let coins: { m: Mesh; dir: number; wait: number; turn: number; v: Vector3; out?: boolean }[] = []

  const setLevel = () => {
    const y = 0.14 + level * 1.42, q = radius(y) + 0.006, y2 = y + 0.13, q2 = radius(y2)
    cut.constant = y
    rim.position.y = y
    rim.scale.set(q, q, 1)
    dots.forEach((x, i) => x.position.set(Math.sin((i / 22) * Math.PI * 2) * q2, y2, Math.cos((i / 22) * Math.PI * 2) * q2))
  }
  const size = () => {
    const w = el.clientWidth, h = el.clientHeight, head = h - 270
    if (!w || !h) return
    r.setSize(w, h, false)
    cam.aspect = w / 270
    cam.setViewOffset(w, 270, 0, -head, w, h)
    r.render(scene, cam)
  }
  const tick = (now: number) => {
    const dt = Math.min(0.033, (now - last) / 1000 || 0.016)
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
      c.m.visible = true
      c.v.y -= 9 * dt
      c.m.position.addScaledVector(c.v, dt)
      c.m.rotation.x += c.turn * dt
      c.m.rotation.z += c.turn * 0.6 * dt
      if (c.dir < 0 && !c.out) {
        c.out = true
        wobble = 0.5
      }
      if (c.dir > 0 ? c.m.position.y >= 1.8 : c.m.position.y >= -1) return true
      scene.remove(c.m)
      if (c.dir > 0) wobble = 1
      return false
    })
    if (wobble > 0.01) {
      wobble *= Math.exp(-4.2 * dt)
      const q = Math.sin(now / 46) * wobble
      pot.scale.set(1 + 0.045 * q, 1 - 0.06 * q, 1 + 0.045 * q)
      pot.rotation.z = 0.05 * Math.sin(now / 70) * wobble
      on = true
    } else {
      pot.scale.set(1, 1, 1)
      pot.rotation.z = 0
    }
    if (drag == null && Math.abs(spin) > 0.001) {
      pot.rotation.y += spin
      spin *= 0.95
      on = true
    }
    r.render(scene, cam)
    running = on ? requestAnimationFrame(tick) : 0
  }
  const go = () => {
    if (running) return
    last = performance.now()
    running = requestAnimationFrame(tick)
  }

  el.onpointerdown = (e) => {
    drag = e.clientX
    el.setPointerCapture(e.pointerId)
    go()
  }
  el.onpointermove = (e) => {
    if (drag == null) return
    spin = (e.clientX - drag) * 0.011
    pot.rotation.y += spin
    drag = e.clientX
  }
  el.onpointerup = el.onpointercancel = () => {
    drag = null
    if (still) spin = 0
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
      coat.color.copy(css("--paint"))
      go()
    },
    tilt(k) {
      if (still) return
      pot.rotation.x = -k * 0.3
      scene.position.y = -k * 0.35
      go()
    },
    coin(dir, count) {
      if (still) return
      pot.rotation.y = 0
      spin = 0
      for (let i = 0; i < count; i++) {
        const m = new Mesh(coinShape, gold)
        m.castShadow = true
        m.visible = false
        m.rotation.z = Math.PI / 2
        m.position.set(dir > 0 ? (i % 2 ? -0.08 : 0.08) * i : 0, dir > 0 ? 4.3 : 1.95, dir > 0 ? 0.82 : 0.95)
        scene.add(m)
        coins.push({ m, dir, wait: i * 0.11, turn: dir > 0 ? 0 : 7 + i, v: dir > 0 ? new Vector3(0, -1, 0) : new Vector3((i % 2 ? -1 : 1) * (1 + 0.35 * i), 4.6 + 0.3 * i, 1.1) })
      }
      go()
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
      r.dispose()
      r.forceContextLoss()
      r.domElement.remove()
    },
  }
}
