import { useLayoutEffect, useMemo, useRef } from 'react'
import { Quaternion, Vector3, type DirectionalLight } from 'three'
import { sunColor, sunPosition, sunUp, sunVector, windowFacesSun, type CeilingSlab, type SunTime, type WindowLight } from '../layout/sunlight.ts'

export type { CeilingSlab, WindowLight }

export function Daylight({
  cx,
  cz,
  span,
  sun,
  windows,
  ceilings = [],
  openRoof = false,
}: {
  cx: number
  cz: number
  span: number
  sun: SunTime
  windows: WindowLight[]
  ceilings?: CeilingSlab[]
  openRoof?: boolean
}) {
  const light = useRef<DirectionalLight>(null)
  const position = useMemo(() => sunPosition(cx, cz, span, sun), [cx, cz, span, sun])
  const color = sunColor(sun)
  const dir = useMemo(() => sunVector(sun), [sun])
  const up = sunUp(sun)

  useLayoutEffect(() => {
    const node = light.current
    if (!node) return
    node.target.position.set(cx, 0.4, cz)
    node.target.updateMatrixWorld()
  }, [cx, cz, position])

  return (
    <>
      <hemisphereLight args={[color, '#cbbca4', up ? 0.82 : 0.28]} />
      <ambientLight intensity={up ? 0.52 : 0.22} color={up ? '#f4efe6' : '#d5dbe3'} />
      <directionalLight
        ref={light}
        position={position}
        intensity={up ? 1.7 : 0.15}
        color={color}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={0.4}
        shadow-camera-far={span * 6}
        shadow-camera-left={-span * 1.2}
        shadow-camera-right={span * 1.2}
        shadow-camera-top={span * 1.2}
        shadow-camera-bottom={-span * 1.2}
        shadow-bias={-0.00045}
      >
        <object3D attach="target" position={[cx, 0.4, cz]} />
      </directionalLight>
      <mesh position={position}>
        <sphereGeometry args={[Math.max(span * 0.045, 0.28), 20, 20]} />
        <meshBasicMaterial color={color} />
      </mesh>
      {ceilings.map((slab) => (
        <mesh
          key={`${slab.x}-${slab.z}-${slab.w}`}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[slab.x, slab.height, slab.z]}
          castShadow
          receiveShadow
        >
          <planeGeometry args={[slab.w, slab.d]} />
          {openRoof ? (
            <meshBasicMaterial colorWrite={false} depthWrite={false} />
          ) : (
            <meshStandardMaterial color="#f6f2ea" roughness={0.92} />
          )}
        </mesh>
      ))}
      {windows.map((win, index) => (
        <LightShaft key={`${win.x}-${win.z}-${index}`} win={win} dir={dir} sun={sun} />
      ))}
    </>
  )
}

function LightShaft({
  win,
  dir,
  sun,
}: {
  win: WindowLight
  dir: { x: number; y: number; z: number }
  sun: SunTime
}) {
  const mesh = useMemo(() => {
    if (!windowFacesSun(win.outwardX, win.outwardZ, sun)) return null
    const ray = new Vector3(-dir.x, -dir.y, -dir.z).normalize()
    const inward = new Vector3(-win.outwardX, 0, -win.outwardZ)
    if (ray.dot(inward) < 0.05) return null
    const length = 1.35 + Math.max(0, ray.dot(inward)) * 1.1
    const quat = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), ray)
    const pos = new Vector3(win.x, win.y, win.z).addScaledVector(ray, length / 2)
    return { quat, pos, length }
  }, [dir, sun, win])
  if (!mesh) return null
  return (
    <mesh position={mesh.pos} quaternion={mesh.quat} frustumCulled={false} renderOrder={2}>
      <boxGeometry args={[Math.max(0.18, win.width * 0.9), Math.max(0.18, win.height * 0.9), mesh.length]} />
      <meshBasicMaterial color="#f2c56a" transparent opacity={0.28} depthWrite={false} />
    </mesh>
  )
}
