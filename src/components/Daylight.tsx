import { useLayoutEffect, useMemo, useRef } from 'react'
import { Quaternion, Vector3, type DirectionalLight } from 'three'
import { sunColor, sunPosition, sunVector, windowFacesSun, type CeilingSlab, type SunWay, type WindowLight } from '../layout/sunlight.ts'

export type { CeilingSlab, WindowLight }

export function Daylight({
  cx,
  cz,
  span,
  way,
  windows,
  ceilings = [],
  openRoof = false,
}: {
  cx: number
  cz: number
  span: number
  way: SunWay
  windows: WindowLight[]
  ceilings?: CeilingSlab[]
  openRoof?: boolean
}) {
  const light = useRef<DirectionalLight>(null)
  const position = useMemo(() => sunPosition(cx, cz, span, way), [cx, cz, span, way])
  const color = sunColor(way)
  const sun = useMemo(() => sunVector(way), [way])

  useLayoutEffect(() => {
    const node = light.current
    if (!node) return
    node.target.position.set(cx, 0.4, cz)
    node.target.updateMatrixWorld()
  }, [cx, cz, position])

  return (
    <>
      <hemisphereLight args={[color, '#cbbca4', 0.82]} />
      <ambientLight intensity={0.52} color="#f4efe6" />
      <directionalLight
        ref={light}
        position={position}
        intensity={1.7}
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
        <LightShaft key={`${win.x}-${win.z}-${index}`} win={win} sun={sun} way={way} />
      ))}
    </>
  )
}

function LightShaft({
  win,
  sun,
  way,
}: {
  win: WindowLight
  sun: { x: number; y: number; z: number }
  way: SunWay
}) {
  const mesh = useMemo(() => {
    if (!windowFacesSun(win.outwardX, win.outwardZ, way)) return null
    const dir = new Vector3(-sun.x, -sun.y, -sun.z).normalize()
    const inward = new Vector3(-win.outwardX, 0, -win.outwardZ)
    if (dir.dot(inward) < 0.05) return null
    const length = 1.35 + Math.max(0, dir.dot(inward)) * 1.1
    const quat = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), dir)
    const pos = new Vector3(win.x, win.y, win.z).addScaledVector(dir, length / 2)
    return { quat, pos, length }
  }, [sun, way, win])
  if (!mesh) return null
  return (
    <mesh position={mesh.pos} quaternion={mesh.quat} frustumCulled={false} renderOrder={2}>
      <boxGeometry args={[Math.max(0.18, win.width * 0.9), Math.max(0.18, win.height * 0.9), mesh.length]} />
      <meshBasicMaterial color="#f2c56a" transparent opacity={0.28} depthWrite={false} />
    </mesh>
  )
}
