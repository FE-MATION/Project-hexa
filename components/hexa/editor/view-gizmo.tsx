'use client'

import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { runtime } from '@/lib/hexa/runtime'

const SIZE = 116
const CX = 46
const CY = 46
const LEN = 30

const AXES = [
  { key: 'x', dir: new THREE.Vector3(1, 0, 0), color: 'var(--axis-x)', label: 'X' },
  { key: 'y', dir: new THREE.Vector3(0, 1, 0), color: 'var(--axis-y)', label: 'Y' },
  { key: 'z', dir: new THREE.Vector3(0, 0, 1), color: 'var(--axis-z)', label: 'Z' },
] as const

const inv = new THREE.Quaternion()
const tmp = new THREE.Vector3()

function snapView(dir: THREE.Vector3) {
  const cam = runtime.editorCamera
  const controls = runtime.controls
  if (!cam || !controls) return
  const dist = cam.position.distanceTo(controls.target)
  const d = dir.clone()
  // Avoid the degenerate straight-down view for OrbitControls.
  if (Math.abs(d.y) > 0.99) d.z += 0.001
  cam.position.copy(controls.target).addScaledVector(d.normalize(), dist)
  cam.lookAt(controls.target)
  controls.update()
  runtime.invalidate()
}

/** Quarter-circle navigation gizmo pinned to the viewport's upper-left corner. */
export function ViewGizmo() {
  const lines = useRef<(SVGLineElement | null)[]>([])
  const pos = useRef<(SVGGElement | null)[]>([])
  const neg = useRef<(SVGGElement | null)[]>([])

  useEffect(() => {
    runtime.viewListener = (camera) => {
      inv.copy(camera.quaternion).invert()
      AXES.forEach((a, i) => {
        tmp.copy(a.dir).applyQuaternion(inv)
        const x = tmp.x * LEN
        const y = -tmp.y * LEN
        const front = tmp.z >= -0.05
        lines.current[i]?.setAttribute('x2', String(CX + x))
        lines.current[i]?.setAttribute('y2', String(CY + y))
        pos.current[i]?.setAttribute('transform', `translate(${CX + x} ${CY + y})`)
        pos.current[i]?.setAttribute('opacity', front ? '1' : '0.6')
        neg.current[i]?.setAttribute('transform', `translate(${CX - x} ${CY - y})`)
      })
    }
    runtime.invalidate()
    return () => {
      runtime.viewListener = null
    }
  }, [])

  return (
    <div
      className="pointer-events-auto absolute top-0 left-0 z-10 origin-top-left overflow-hidden land:scale-75 border-r border-b bg-panel/80 backdrop-blur-sm"
      style={{ width: SIZE, height: SIZE, borderBottomRightRadius: SIZE }}
      role="group"
      aria-label="View orientation gizmo"
    >
      <svg width={SIZE} height={SIZE} className="block">
        <circle cx={CX} cy={CY} r={LEN + 8} fill="none" stroke="var(--border)" strokeDasharray="2 3" />
        {AXES.map((a, i) => (
          <g key={a.key}>
            <line
              ref={(el) => {
                lines.current[i] = el
              }}
              x1={CX}
              y1={CY}
              x2={CX}
              y2={CY}
              stroke={a.color}
              strokeWidth={2.5}
              strokeLinecap="round"
            />
            <g
              ref={(el) => {
                neg.current[i] = el
              }}
            >
              <circle
                r={6}
                fill="var(--background)"
                stroke={a.color}
                strokeWidth={1.5}
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                aria-label={`View from negative ${a.label}`}
                onClick={() => snapView(a.dir.clone().negate())}
                onKeyDown={(e) => e.key === 'Enter' && snapView(a.dir.clone().negate())}
              />
            </g>
            <g
              ref={(el) => {
                pos.current[i] = el
              }}
            >
              <circle
                r={9}
                fill={a.color}
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                aria-label={`View from positive ${a.label}`}
                onClick={() => snapView(a.dir.clone())}
                onKeyDown={(e) => e.key === 'Enter' && snapView(a.dir.clone())}
              />
              <text textAnchor="middle" dy="3.5" fontSize="10" fontWeight="700" fill="var(--background)" pointerEvents="none">
                {a.label}
              </text>
            </g>
          </g>
        ))}
      </svg>
    </div>
  )
}
