import { Plane, Raycaster, Vector2, Vector3, type Camera, type Object3D } from 'three'

const ndc = new Vector2()
const raycaster = new Raycaster()
const floor = new Plane(new Vector3(0, 1, 0), 0)
const hit = new Vector3()

function pointerNdc(event: PointerEvent, el: HTMLElement): Vector2 | null {
  const rect = el.getBoundingClientRect()
  if (rect.width < 1 || rect.height < 1) return null
  ndc.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1)
  return ndc
}

export function floorFromPointer(event: PointerEvent, camera: Camera, el: HTMLElement): { x: number; y: number } | null {
  if (!pointerNdc(event, el)) return null
  camera.updateMatrixWorld()
  raycaster.setFromCamera(ndc, camera)
  if (!raycaster.ray.intersectPlane(floor, hit)) return null
  return { x: -hit.x * 100, y: hit.z * 100 }
}

export function furnitureIdFromHits(event: PointerEvent, camera: Camera, el: HTMLElement, root: Object3D | null): string | null {
  if (!root || !pointerNdc(event, el)) return null
  camera.updateMatrixWorld()
  raycaster.setFromCamera(ndc, camera)
  const hits = raycaster.intersectObject(root, true)
  for (const entry of hits) {
    let node: Object3D | null = entry.object
    while (node) {
      const id = node.userData?.furnitureId
      if (typeof id === 'string' && id.length > 0) return id
      node = node.parent
    }
  }
  return null
}
