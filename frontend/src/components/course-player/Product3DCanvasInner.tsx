'use client'

import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { Bounds, Center, Html, OrbitControls, useGLTF } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import * as THREE from 'three'

export type CameraPreset = 'front' | 'side' | 'rear' | 'wheel' | 'interior'

const PRESET_POS: Record<CameraPreset, [number, number, number]> = {
  front: [0, 1.1, 4.2],
  side: [4.2, 1.1, 0.2],
  rear: [0, 1.1, -4.2],
  wheel: [2.4, 0.45, 2.2],
  interior: [0.2, 1.15, 0.6],
}

class CanvasErrorBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    this.props.onError()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

function PaintModel({
  url,
  paint,
  hotspot,
  onHotspot,
}: {
  url: string
  paint: string
  hotspot: string | null
  onHotspot: (id: string) => void
}) {
  const gltf = useGLTF(url)
  const scene = useMemo(() => gltf.scene.clone(true), [gltf.scene])

  useEffect(() => {
    scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh
      if (!mesh.isMesh) return
      const name = `${mesh.name} ${((mesh.material as THREE.Material)?.name || '')}`.toLowerCase()
      if (!/(paint|body|carpaint|exterior)/.test(name)) return
      const material = mesh.material
      const apply = (mat: THREE.Material) => {
        const std = mat as THREE.MeshStandardMaterial
        if (std.color) std.color = new THREE.Color(paint)
      }
      if (Array.isArray(material)) material.forEach(apply)
      else if (material) apply(material)
    })
  }, [paint, scene])

  return (
    <Center>
      <primitive
        object={scene}
        onClick={(event: { stopPropagation: () => void; object: THREE.Object3D }) => {
          event.stopPropagation()
          const id = event.object.name || 'body'
          onHotspot(id)
        }}
      />
      {hotspot ? (
        <Html position={[0, 1.4, 0]} center>
          <span className="rounded-md bg-[color:var(--s1)] px-2 py-1 text-[11px] text-[color:var(--t1)] shadow">
            {hotspot}
          </span>
        </Html>
      ) : null}
    </Center>
  )
}

function CameraRig({ preset }: { preset: CameraPreset }) {
  const { camera } = useThree()
  useEffect(() => {
    const [x, y, z] = PRESET_POS[preset]
    camera.position.set(x, y, z)
    camera.lookAt(0, 0.6, 0)
  }, [camera, preset])
  return null
}

function ContextLoss({ onLost }: { onLost: () => void }) {
  const { gl } = useThree()
  useEffect(() => {
    const canvas = gl.domElement
    const handle = (event: Event) => {
      event.preventDefault()
      onLost()
    }
    canvas.addEventListener('webglcontextlost', handle)
    return () => canvas.removeEventListener('webglcontextlost', handle)
  }, [gl, onLost])
  return null
}

export default function Product3DCanvasInner({
  url,
  paint,
  preset,
  resetKey,
  hotspot,
  onHotspot,
  onFail,
}: {
  url: string
  paint: string
  preset: CameraPreset
  resetKey: number
  hotspot: string | null
  onHotspot: (id: string) => void
  onFail: () => void
}) {
  const controls = useRef<OrbitControlsImpl | null>(null)
  useEffect(() => {
    controls.current?.reset()
  }, [resetKey])

  return (
    <CanvasErrorBoundary onError={onFail}>
      <Canvas
        frameloop="demand"
        dpr={[1, 2]}
        camera={{ position: PRESET_POS[preset], fov: 40 }}
        onCreated={({ gl }) => {
          gl.setClearColor('#000000', 0)
        }}
      >
        <ContextLoss onLost={onFail} />
        <CameraRig preset={preset} />
        <ambientLight intensity={0.85} />
        <directionalLight position={[4, 6, 3]} intensity={1.1} />
        <Suspense fallback={null}>
          <Bounds fit clip margin={1.2}>
            <PaintModel url={url} paint={paint} hotspot={hotspot} onHotspot={onHotspot} />
          </Bounds>
        </Suspense>
        <OrbitControls ref={controls} makeDefault enablePan={false} />
      </Canvas>
    </CanvasErrorBoundary>
  )
}
