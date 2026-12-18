import { cosmetics, type Outfit } from './catalog'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

const point = (x: number, y: number, z = 0) => new T.Vector3(x, y, z)
const up = point(0, 1)
const mix = T.MathUtils.lerp

// Solve the hinge position between a planted extremity and a moving socket.
function hinge(a: T.Vector3, b: T.Vector3, bend: T.Vector3, length: number) {
  const axis = b.clone().sub(a).normalize()
  const height = Math.sqrt(Math.max(0, length ** 2 - a.distanceToSquared(b) / 4))
  bend.addScaledVector(axis, -bend.dot(axis)).setLength(height)
  return a.clone().lerp(b, .5).add(bend)
}

export function createRing(canvas: HTMLCanvasElement, outfit: Outfit = {}, rival: Outfit = {}, preview = false) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true })
  if (!context) return null
  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-4, 4, 3.55, -.59, .1, 50)
  camera.position.set(0, 1.6, 12)
  camera.lookAt(0, 0, 0)
  const resize = () => {
    const { clientWidth: width, clientHeight: height } = canvas
    if (!width || !height) return
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(width, height, false)
    camera.right = 2.07 * width / height
    camera.left = -camera.right
    camera.updateProjectionMatrix()
  }
  if (!preview && (outfit.headgear || rival.headgear)) {
    camera.top += .23
    camera.updateProjectionMatrix()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  scene.add(new T.HemisphereLight(0xfffaff, 0x777da7, 1.8))
  for (const [x, y, z, power] of [[-4, 7, 4, 2.1], [2, 4, -4, 4]]) {
    const light = new T.DirectionalLight(0xfffaff, power)
    light.position.set(x, y, z)
    scene.add(light)
  }

  const sphere = new T.SphereGeometry(1, 24, 16)
  const cylinder = new T.CylinderGeometry(1, 1, 1, 16)
  const dark = 0x24283c
  const white = 0xf4f0ea
  const materials = new Map<number, T.MeshStandardMaterial>()
  function part(parent: T.Object3D, geometry: T.BufferGeometry, color: number) {
    if (!materials.has(color)) materials.set(color, new T.MeshStandardMaterial({ color, roughness: .36, metalness: .12 }))
    const mesh = new T.Mesh(geometry, materials.get(color))
    parent.add(mesh)
    return mesh
  }
  function ball(parent: T.Object3D, color: number, x: number, y = x, z = x) {
    const mesh = part(parent, sphere, color)
    mesh.scale.set(x, y, z)
    return mesh
  }
  function box(parent: T.Object3D, color: number, w: number, h: number, d: number, radius: number) {
    return part(parent, new RoundedBoxGeometry(w, h, d, 3, radius), color)
  }
  function link(parent: T.Object3D, color: number, radius: number) {
    const bone = part(parent, cylinder, color)
    return (a: T.Vector3, b: T.Vector3) => {
      bone.position.copy(a).lerp(b, .5)
      bone.scale.set(radius, a.distanceTo(b), radius)
      bone.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize())
    }
  }

  function boxer(side: number, fallback: number, look: Outfit) {
    const color = cosmetics.find(c => c.id === look.suit)?.color ?? fallback
    const leather = cosmetics.find(c => c.id === look.gloves)?.color ?? color
    const hat = cosmetics.find(c => c.id === look.headgear)
    const root = new T.Group()
    root.position.x = preview ? 0 : -side * 1.14
    root.visible = !preview || side === 1
    root.scale.x = side
    scene.add(root)
    const shadow = new T.Mesh(sphere, new T.MeshBasicMaterial({ color: 0x090817, transparent: true, opacity: .58 }))
    shadow.scale.set(1.03, .018, .46)
    root.add(shadow)
    const spine = link(root, dark, .19)
    const waist = box(root, dark, .49, .33, .62, .12)
    const belt = box(root, white, .5, .1, .62, .035)
    const chest = box(root, color, .56, .59, .73, .19)
    const neck = link(root, dark, .14)
    const head = new T.Group()
    root.add(head)
    box(head, color, .81, .74, .79, .29)
    box(head, 0x111525, .34, .39, .74, .16).position.set(.27, -.025, 0)
    if (hat?.id === 'band') {
      box(head, hat.color, .84, .102, .84, .05).position.y = .2
      for (const sign of [-1, 1]) {
        const tail = box(head, hat.color, .34, .09, .09, .034)
        tail.position.set(-.49, .14 + sign * .06, 0)
        tail.rotation.z = .32 - sign * .34
      }
    } else if (hat?.id === 'crown') {
      const rim = part(head, cylinder, hat.color)
      rim.scale.set(.33, .13, .33)
      rim.position.y = .36
      for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4
        const tip = part(head, new T.ConeGeometry(.095, .17, 5), hat.color)
        tip.position.set(.265 * Math.cos(angle), .49, .265 * Math.sin(angle))
        ball(head, 0xffee90, .032).position.copy(tip.position).y += .083
      }
    } else if (hat?.id === 'ears') {
      for (const sign of [-1, 1]) {
        const ear = part(head, new T.ConeGeometry(.16, .29, 4), hat.color)
        ear.position.set(-.05, .415, sign * .26)
        ear.rotation.x = sign * .38
      }
    }
    for (const sign of [-1, 1]) {
      ball(head, dark, .145, .145, .06).position.set(-.11, -.025, sign * .38)
      ball(head, white, .085, .085, .035).position.set(-.11, -.025, sign * .43)
      const eye = box(head, white, .045, .135, .065, .022)
      eye.position.set(.44, -.025, sign * .143)
      eye.rotation.x = sign * .3
    }
    const limbs = [-1, 1].map(sign => {
      const thigh = link(root, dark, .122)
      const shin = link(root, color, .122)
      const knee = ball(root, dark, .145)
      const shoe = box(root, color, .5, .26, .33, .108)
      const sole = box(root, dark, .52, .085, .35, .04)
      const shoulder = ball(root, color, .166)
      const upper = link(root, dark, .099)
      const lower = link(root, color, .112)
      const elbow = ball(root, dark, .12)
      const tape = link(root, white, .143)
      const glove = new T.Group()
      root.add(glove)
      box(glove, leather, .49, .51, .48, .2)
      ball(glove, leather, .125, .16, .145).position.set(.15, -.09, -.14 * sign)
      return { sign, thigh, shin, knee, shoe, sole, shoulder, upper, lower, elbow, tape, glove }
    })

    // A damped impulse travels from the head to the torso and loose arms.
    let impactAt = -Infinity
    let downAt = Infinity
    let wonAt = Infinity
    const spring = (age: number, frequency: number) =>
      age < 0 || age > .7 ? 0 : 1.93 * Math.exp(-10 * age) * Math.sin(frequency * age)
    return (time: number, strike: number, hand: number, hit: boolean, winner: number, reduced: boolean) => {
      if (hit) impactAt = time
      if (winner === -side && downAt === Infinity) downAt = time
      if (winner === side && wonAt === Infinity) wonAt = time
      const age = time - impactAt
      const recoil = spring(age, 18) * (1 - strike)
      const loose = spring(age - .05, 15)
      const phase = (reduced ? 0 : time) * 4.7 + side
      // Knees give way first. The torso rotates around the hips and the head
      // and gloves follow with a delayed bounce against the mat.
      const fall = reduced && winner === -side ? 2 : time - downAt
      const drop = T.MathUtils.smoothstep(fall, .04, .49)
      const roll = T.MathUtils.smoothstep(fall, .12, .64)
      const flop = T.MathUtils.smoothstep(fall, .23, .72)
      const lift = T.MathUtils.smoothstep(time - wonAt, .24, .72)
      const bounce = .044 * Math.sin(phase) * (1 - drop)
      const hip = point(mix(.04 * Math.cos(phase) + strike * .18 - recoil * .16, -.21, drop),
        mix(.95 + bounce - recoil * .11, .25, drop) + .12 * Math.abs(spring(fall - .49, 19)))
      const tilt = mix(-.12 - strike * .23 + recoil * .42, 1.47, roll)
      const body = hip.clone().add(point(-.605 * Math.sin(tilt), .605 * Math.cos(tilt)))
      // Turn into the depth of the ring on narrow screens.
      root.rotation.y = preview ? -.63 : side * roll * T.MathUtils.clamp(3.4 - camera.right, 0, 1.18)
      shadow.position.x = -.32 * drop
      shadow.scale.x = 1.03 + .49 * roll
      waist.position.copy(hip)
      belt.position.copy(hip).y += .135
      spine(hip, body)
      chest.position.copy(body)
      chest.rotation.z = tilt
      waist.rotation.z = tilt
      belt.rotation.z = tilt
      belt.position.x -= .135 * Math.sin(tilt)
      belt.position.y += .135 * (Math.cos(tilt) - 1)
      chest.rotation.y = .35 + hand * strike * .65
      head.position.copy(body).add(point(.082 - spring(age, 24) * .16, .665))
      head.position.lerp(body.clone().add(point(-.655, .115)), flop)
      head.position.y += .13 * Math.abs(spring(fall - .72, 20))
      head.rotation.set(0, -.46, mix(-.11 + spring(age, 24) * .54 + bounce, 1.44, flop))
      neck(body, head.position)
      for (const limb of limbs) {
        const { sign } = limb
        const ankle = point(sign * .54, .18, sign * .27)
        ankle.lerp(point(.63 + sign * .17, .18, sign * .32), roll)
        ankle.y += (.32 + sign * .12) * Math.sin(Math.PI * roll)
        const socket = hip.clone().add(point(sign * .11, 0, sign * .17))
        const knee = hinge(socket, ankle, point(1 - roll, roll, sign * .3), .49)
        limb.thigh(socket, knee)
        limb.shin(knee, ankle)
        limb.knee.position.copy(knee)
        limb.shoe.position.copy(ankle).add(point(.065, -.025))
        limb.sole.position.copy(limb.shoe.position).y -= .106
        const reach = hand === sign ? strike : 0
        const start = body.clone().add(point(-.11 * sign + reach * (.3 + .11 * sign), .045, sign * .355))
        const end = body.clone().add(point(.47 - sign * .136, .35 - sign * .108 + bounce - loose * .35, sign * (.42 + loose * .19)))
        end.lerp(point(1.65, sign === 1 ? 2.04 : 2.23, sign * .16), reach)
        end.lerp(body.clone().add(point(.19 + sign * .23, .98, sign * .62)), lift)
        end.lerp(point(-.1 + sign * .25, .26 + .18 * Math.abs(spring(fall - .72, 16)), sign * .73), flop)
        const elbow = hinge(start, end, point(-.35, -1, sign * .18), .535)
        elbow.y = Math.max(.14, elbow.y)
        limb.shoulder.position.copy(start)
        limb.upper(start, elbow)
        limb.elbow.position.copy(elbow)
        limb.lower(elbow, end)
        limb.tape(end.clone().lerp(elbow, .59), end.clone().lerp(elbow, .35))
        limb.glove.position.copy(end)
        limb.glove.rotation.z = mix(-.23, -1.4, reach)
      }
    }
  }
  const player = boxer(1, 0xff5035, outfit)
  const ai = boxer(-1, 0x27baff, rival)
  const sparks = Array.from({ length: 10 }, (_, i) => {
    const spark = new T.Mesh(sphere, new T.MeshBasicMaterial({ color: i % 2 ? 0xffca62 : 0xffffef }))
    scene.add(spark)
    return spark
  })
  return {
    draw(time: number, side: number, hand: number, progress: number, impact: boolean, ko: boolean, reduced: boolean, winner: number) {
      const strike = Math.sin(Math.PI / 2 * Math.min(progress / .36, (1 - progress) / .64)) ** 2
      const hit = Math.max(0, (progress - .36) / .64)
      player(time, side === 1 ? strike : 0, hand, side === -1 && impact, winner, reduced)
      ai(time, side === -1 ? strike : 0, hand, side === 1 && impact, winner, reduced)
      sparks.forEach((spark, i) => {
        spark.visible = !reduced && hit > 0 && hit < .79
        const angle = i * Math.PI / 5
        const r = .19 + hit * (ko ? 1.32 : .92)
        spark.position.set(side * .69 + r * Math.cos(angle), 2.17 + r * Math.sin(angle), .85)
        spark.rotation.z = angle
        spark.scale.set(.19 * (1 - hit), .032 * (1 - hit), .02)
      })
      renderer.render(scene, camera)
    },
    dispose() {
      observer.disconnect()
      scene.traverse(obj => {
        if (obj instanceof T.Mesh) {
          obj.geometry.dispose()
          obj.material.dispose()
        }
      })
      renderer.dispose()
    },
  }
}
