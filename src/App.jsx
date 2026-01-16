import { useState, useEffect, useRef } from 'react'

const USE_PLACEHOLDER_IMAGES = false
const PLACEHOLDER_URL = "https://placehold.co/600x800?text=Cat"
const ENABLE_MOUSE_REPEL_ON_MOBILE = false

const TOTAL_CATS = 12
const SWIPE_THRESHOLD = 120
const VELOCITY_THRESHOLD = 0.5

const HINT_BASE_SIZE = 1.1
const HINT_PULSE_AMPLITUDE = 0.25
const HINT_PULSE_SPEED = 0.004

// --- Background Settings ---
const GRID_COLS_DEFAULT = 24
const GRID_ROWS_DEFAULT = 14

// Opacity Control
const BASE_OPACITY = 0.2
const NOISE_AMPLITUDE = 0.11    
const GLOBAL_OPACITY_SCALE = 0.3

const NOISE_SPEED = 0.0008
const NOISE_SCALE = 0.014
const MOUSE_RADIUS = 180
const REPEL_STRENGTH = 2.6
const SPRING_STRENGTH = 0.07
const DAMPING = 0.88
const SHOCKWAVE_SPEED = 10
const SHOCKWAVE_STRENGTH = 3.2
const SHOCKWAVE_WIDTH = 60

// --- Result Rain Settings ---
const RAIN_SPEED_BASE = 2.5
const RAIN_SPEED_VAR = 1.5

const isMobile = window.matchMedia("(pointer: coarse)").matches

function makeCats() {
    return Array.from({ length: TOTAL_CATS }, (_, i) => ({
        id: i,
        url: USE_PLACEHOLDER_IMAGES
            ? `${PLACEHOLDER_URL}&id=${i}`
            : `https://cataas.com/cat?random=${Math.random()}`
    }))
}

// --- Noise Module ---
const noise = (function () {
    const module = {}
    function Grad(x, y, z) { this.x = x; this.y = y; this.z = z }
    Grad.prototype.dot2 = function (x, y) { return this.x * x + this.y * y }
    const grad3 = [new Grad(1, 1, 0), new Grad(-1, 1, 0), new Grad(1, -1, 0), new Grad(-1, -1, 0),
    new Grad(1, 0, 1), new Grad(-1, 0, 1), new Grad(1, 0, -1), new Grad(-1, 0, -1),
    new Grad(0, 1, 1), new Grad(0, -1, 1), new Grad(0, 1, -1), new Grad(0, -1, -1)]
    const p = [...Array(256)].map((_, i) => i).sort(() => Math.random() - 0.5)
    const perm = new Array(512), gradP = new Array(512)
    module.seed = function (seed) {
        for (let i = 0; i < 256; i++) {
            perm[i] = perm[i + 256] = p[i]
            gradP[i] = gradP[i + 256] = grad3[p[i] % 12]
        }
    }
    module.seed()
    const F2 = 0.5 * (Math.sqrt(3) - 1)
    const G2 = (3 - Math.sqrt(3)) / 6
    module.simplex2 = function (xin, yin) {
        let n0, n1, n2
        const s = (xin + yin) * F2
        let i = Math.floor(xin + s)
        let j = Math.floor(yin + s)
        const t = (i + j) * G2
        const x0 = xin - i + t
        const y0 = yin - j + t
        let i1, j1
        if (x0 > y0) { i1 = 1; j1 = 0 } else { i1 = 0; j1 = 1 }
        const x1 = x0 - i1 + G2
        const y1 = y0 - j1 + G2
        const x2 = x0 - 1 + 2 * G2
        const y2 = y0 - 1 + 2 * G2
        i &= 255; j &= 255
        const gi0 = gradP[i + perm[j]]
        const gi1 = gradP[i + i1 + perm[j + j1]]
        const gi2 = gradP[i + 1 + perm[j + 1]]
        let t0 = 0.5 - x0 * x0 - y0 * y0
        if (t0 < 0) n0 = 0; else { t0 *= t0; n0 = t0 * t0 * gi0.dot2(x0, y0) }
        let t1 = 0.5 - x1 * x1 - y1 * y1
        if (t1 < 0) n1 = 0; else { t1 *= t1; n1 = t1 * t1 * gi1.dot2(x1, y1) }
        let t2 = 0.5 - x2 * x2 - y2 * y2
        if (t2 < 0) n2 = 0; else { t2 *= t2; n2 = t2 * t2 * gi2.dot2(x2, y2) }
        return 70 * (n0 + n1 + n2)
    }
    return module
})()

export default function App() {
    const [gameState, setGameState] = useState('welcome')
    const [cats] = useState(makeCats)
    const [index, setIndex] = useState(0)
    const [liked, setLiked] = useState([])
    const [showHint, setShowHint] = useState(false)
    const [hintPulse, setHintPulse] = useState(0)

    const topCardRef = useRef(null)
    const likeIndicatorRef = useRef(null)
    const nopeIndicatorRef = useRef(null)

    const dragInfo = useRef({ startX: 0, startY: 0, currentX: 0, currentY: 0, startTime: 0, isDragging: false, locked: false })
    const idleTimer = useRef(null)

    // Canvas Refs
    const canvasRef = useRef(null)
    const particlesRef = useRef([])
    const mouseRef = useRef({ x: -9999, y: -9999, active: false })
    const shockwaveRef = useRef(null)

    const current = cats[index]
    const stack = [cats[index], cats[index + 1], cats[index + 2], cats[index + 3]].filter(Boolean)

    useEffect(() => {
        let raf
        const loop = t => {
            setHintPulse(Math.sin(t * HINT_PULSE_SPEED))
            raf = requestAnimationFrame(loop)
        }
        raf = requestAnimationFrame(loop)
        return () => cancelAnimationFrame(raf)
    }, [])

    useEffect(() => {
        document.body.style.overflow = "hidden"
        return () => document.body.style.overflow = ""
    }, [])

    // --- Main Background Particle System ---
    useEffect(() => {
        const canvas = canvasRef.current
        const ctx = canvas.getContext('2d', { alpha: false })
        let GRID_COLS = GRID_COLS_DEFAULT
        let GRID_ROWS = GRID_ROWS_DEFAULT

        const resize = () => {
            canvas.width = window.innerWidth
            canvas.height = window.innerHeight
            const vertical = window.innerHeight > window.innerWidth
            GRID_COLS = vertical ? GRID_ROWS_DEFAULT / 2 : GRID_COLS_DEFAULT
            GRID_ROWS = vertical ? GRID_COLS_DEFAULT / 2 : GRID_ROWS_DEFAULT
            const gw = canvas.width / GRID_COLS
            const gh = canvas.height / GRID_ROWS
            const arr = []
            for (let j = 0; j < GRID_ROWS; j++) {
                for (let i = 0; i < GRID_COLS; i++) {
                    const x = i * gw + gw / 2
                    const y = j * gh + gh / 2
                    arr.push({ baseX: x, baseY: y, x, y, vx: 0, vy: 0, phase: Math.random() * Math.PI * 2 })
                }
            }
            particlesRef.current = arr
        }
        resize()
        window.addEventListener('resize', resize)

        let raf
        const animate = time => {
            raf = requestAnimationFrame(animate)

            // FIX SMEAR: Reset alpha before clearing
            ctx.globalAlpha = 1.0
            ctx.fillStyle = '#0a0a0a'
            ctx.fillRect(0, 0, canvas.width, canvas.height)

            const allowMouse = (!isMobile || ENABLE_MOUSE_REPEL_ON_MOBILE)

            particlesRef.current.forEach(p => {
                p.vx += (p.baseX - p.x) * SPRING_STRENGTH
                p.vy += (p.baseY - p.y) * SPRING_STRENGTH

                if (allowMouse && mouseRef.current.active) {
                    const dx = p.x - mouseRef.current.x
                    const dy = p.y - mouseRef.current.y
                    const dist = Math.hypot(dx, dy)
                    if (dist < MOUSE_RADIUS && dist > 1) {
                        const force = (1 - dist / MOUSE_RADIUS) ** 1.6 * REPEL_STRENGTH
                        p.vx += (dx / dist) * force
                        p.vy += (dy / dist) * force
                    }
                }

                if (shockwaveRef.current) {
                    const sw = shockwaveRef.current
                    const dx = p.x - sw.x
                    const dy = p.y - sw.y
                    const dist = Math.hypot(dx, dy)
                    const ring = Math.abs(dist - sw.radius)
                    if (ring < SHOCKWAVE_WIDTH) {
                        const force = (1 - ring / SHOCKWAVE_WIDTH) ** 1.5 * SHOCKWAVE_STRENGTH
                        p.vx += (dx / dist) * force
                        p.vy += (dy / dist) * force
                    }
                }

                p.vx *= DAMPING; p.vy *= DAMPING
                p.x += p.vx; p.y += p.vy

                // Rendering
                const rawN = noise.simplex2(p.baseX * NOISE_SCALE, p.baseY * NOISE_SCALE + time * NOISE_SPEED + p.phase)
                const n = (rawN + 1) / 2

                const calculatedAlpha = (BASE_OPACITY + n * NOISE_AMPLITUDE) * GLOBAL_OPACITY_SCALE
                ctx.globalAlpha = Math.max(0, calculatedAlpha)

                ctx.font = `${Math.min(canvas.width / GRID_COLS, canvas.height / GRID_ROWS) * 0.75}px system-ui`
                ctx.textAlign = 'center'
                ctx.textBaseline = 'middle'
                ctx.fillStyle = '#fff'
                ctx.fillText('🐱', p.x, p.y)
            })

            if (shockwaveRef.current) {
                shockwaveRef.current.radius += SHOCKWAVE_SPEED
                if (shockwaveRef.current.radius > Math.hypot(window.innerWidth, window.innerHeight))
                    shockwaveRef.current = null
            }
        }
        raf = requestAnimationFrame(animate)
        return () => cancelAnimationFrame(raf)
    }, [])

    useEffect(() => {
        if (isMobile) return
        const onMove = e => mouseRef.current = { x: e.clientX, y: e.clientY, active: true }
        const onLeave = () => mouseRef.current.active = false
        window.addEventListener('mousemove', onMove)
        window.addEventListener('mouseleave', onLeave)
        return () => {
            window.removeEventListener('mousemove', onMove)
            window.removeEventListener('mouseleave', onLeave)
        }
    }, [])

    function resetIdle() {
        clearTimeout(idleTimer.current)
        setShowHint(false)
        idleTimer.current = setTimeout(() => setShowHint(true), 2500)
    }
    useEffect(() => { resetIdle() }, [])

    function updateCardTransform(x, y) {
        if (!topCardRef.current) return
        const rot = x * 0.05
        topCardRef.current.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${rot}deg)`

        if (likeIndicatorRef.current && nopeIndicatorRef.current) {
            const width = window.innerWidth * 0.5
            const progress = x / width

            if (x > 0) {
                const intensity = Math.min(progress, 1)
                likeIndicatorRef.current.style.opacity = intensity
                likeIndicatorRef.current.style.transform = `scale(${1 + intensity * 0.5}) translateY(-50%)`
                nopeIndicatorRef.current.style.opacity = 0
            } else {
                const intensity = Math.min(Math.abs(progress), 1)
                nopeIndicatorRef.current.style.opacity = intensity
                nopeIndicatorRef.current.style.transform = `scale(${1 + intensity * 0.5}) translateY(-50%)`
                likeIndicatorRef.current.style.opacity = 0
            }
        }
    }

    function handleStart(cx, cy) {
        if (dragInfo.current.locked || gameState !== 'playing') return
        resetIdle()
        dragInfo.current.isDragging = true
        dragInfo.current.startX = cx
        dragInfo.current.startY = cy
        dragInfo.current.startTime = Date.now()

        if (topCardRef.current) {
            topCardRef.current.style.transition = 'none'
        }
    }

    function handleMove(cx, cy) {
        if (!dragInfo.current.isDragging || dragInfo.current.locked) return
        const dx = cx - dragInfo.current.startX
        const dy = cy - dragInfo.current.startY
        dragInfo.current.currentX = dx
        dragInfo.current.currentY = dy
        updateCardTransform(dx, dy)
    }

    function handleEnd() {
        if (!dragInfo.current.isDragging || dragInfo.current.locked) return
        dragInfo.current.isDragging = false

        const dx = dragInfo.current.currentX
        const dt = Date.now() - dragInfo.current.startTime
        const velocity = Math.abs(dx / dt)

        if (dx > SWIPE_THRESHOLD || (dx > 20 && velocity > VELOCITY_THRESHOLD)) {
            commitSwipe("like")
        } else if (dx < -SWIPE_THRESHOLD || (dx < -20 && velocity > VELOCITY_THRESHOLD)) {
            commitSwipe("nope")
        } else {
            if (topCardRef.current) {
                topCardRef.current.style.transition = 'transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1)'
                topCardRef.current.style.transform = 'translate3d(0,0,0) rotate(0deg)'
            }
            if (likeIndicatorRef.current) likeIndicatorRef.current.style.opacity = 0
            if (nopeIndicatorRef.current) nopeIndicatorRef.current.style.opacity = 0
        }

        dragInfo.current.currentX = 0
        dragInfo.current.currentY = 0
    }

    function commitSwipe(type) {
        dragInfo.current.locked = true
        shockwaveRef.current = { x: window.innerWidth / 2, y: window.innerHeight / 2, radius: 40 }

        if (topCardRef.current) {
            const destX = type === "like" ? window.innerWidth + 200 : -window.innerWidth - 200
            const rot = type === "like" ? 30 : -30
            topCardRef.current.style.transition = 'transform 0.4s ease-out'
            topCardRef.current.style.transform = `translate3d(${destX}px, 0, 0) rotate(${rot}deg)`
        }

        if (likeIndicatorRef.current) likeIndicatorRef.current.style.opacity = 0
        if (nopeIndicatorRef.current) nopeIndicatorRef.current.style.opacity = 0

        setTimeout(() => {
            if (type === "like") setLiked(p => [...p, current])

            if (index >= cats.length - 1) {
                setGameState('results')
            } else {
                setIndex(p => p + 1)
            }

            dragInfo.current.locked = false
            resetIdle()
        }, 300)
    }

    return (
        <div className="app">
            {/* Main Background: Fixed behind everything */}
            <canvas ref={canvasRef} className="bg-canvas" />

            {gameState === 'welcome' && (
                <div className="welcome-screen" onClick={() => setGameState('playing')}>
                    <div className="logo-container">
                        <img src="/CatTinderLogo.png" alt="Cat Tinder" className="logo" />
                        <p className="tap-start">Tap to Start</p>
                    </div>
                </div>
            )}

            {gameState === 'results' && (
                <Results liked={liked} total={cats.length} />
            )}

            {gameState === 'playing' && (
                <>
                    <div className="ui-overlay">
                        <div ref={likeIndicatorRef} className="edge-indicator like">❤</div>
                        <div ref={nopeIndicatorRef} className="edge-indicator nope">✕</div>

                        {showHint && (
                            <div className="hint-wrap"
                                style={{ fontSize: `${HINT_BASE_SIZE + hintPulse * HINT_PULSE_AMPLITUDE}rem` }}>
                                <div className="hint-text">Swipe right to like · Swipe left to skip</div>
                                <div className="hint-finger">👆</div>
                            </div>
                        )}

                        <p className="counter">{index + 1} / {cats.length}</p>
                    </div>

                    <div className="stack">
                        {stack.map((cat, i) => {
                            const isTop = i === 0
                            return (
                                <div key={cat.id}
                                    ref={isTop ? topCardRef : null}
                                    className={`card stack-card ${isTop ? "top-card" : ""}`}
                                    style={{ "--stack-index": i }}
                                    onMouseDown={isTop ? e => handleStart(e.clientX, e.clientY) : undefined}
                                    onMouseMove={isTop ? e => handleMove(e.clientX, e.clientY) : undefined}
                                    onMouseUp={isTop ? handleEnd : undefined}
                                    onMouseLeave={isTop ? handleEnd : undefined}
                                    onTouchStart={isTop ? e => handleStart(e.touches[0].clientX, e.touches[0].clientY) : undefined}
                                    onTouchMove={isTop ? e => { e.preventDefault(); handleMove(e.touches[0].clientX, e.touches[0].clientY) } : undefined}
                                    onTouchEnd={isTop ? handleEnd : undefined}
                                >
                                    <img src={cat.url} draggable="false" alt="" />
                                </div>
                            )
                        })}
                    </div>
                </>
            )}
        </div>
    )
}

function Results({ liked, total }) {
    const canvasRef = useRef(null)

    useEffect(() => {
        document.body.style.overflow = "auto"
    }, [])

    useEffect(() => {
        const canvas = canvasRef.current
        const ctx = canvas.getContext('2d')
        let w = canvas.width = window.innerWidth
        let h = canvas.height = window.innerHeight

        const dropCount = Math.max(10, Math.min(150, liked.length * 12))

        const drops = Array.from({ length: dropCount }, () => ({
            x: Math.random() * w,
            y: Math.random() * h - h,
            v: RAIN_SPEED_BASE + Math.random() * RAIN_SPEED_VAR,
            size: 14 + Math.random() * 20,
            opacity: (BASE_OPACITY + Math.random() * NOISE_AMPLITUDE) * GLOBAL_OPACITY_SCALE * 2
        }))

        const resize = () => {
            w = canvas.width = window.innerWidth
            h = canvas.height = window.innerHeight
        }
        window.addEventListener('resize', resize)

        let raf
        const animate = () => {
            raf = requestAnimationFrame(animate)

            // FIX SMEAR: Reset alpha before clearing
            ctx.globalAlpha = 1.0
            ctx.clearRect(0, 0, w, h)

            drops.forEach(d => {
                d.y += d.v
                if (d.y > h + 50) {
                    d.y = -50
                    d.x = Math.random() * w
                }

                ctx.globalAlpha = d.opacity
                ctx.font = `${d.size}px system-ui`
                ctx.textAlign = 'center'
                ctx.textBaseline = 'middle'
                ctx.fillStyle = '#fff'
                ctx.fillText('🐱', d.x, d.y)
            })
        }
        raf = requestAnimationFrame(animate)
        return () => cancelAnimationFrame(raf)
    }, [liked.length])

    const ratio = total > 0 ? liked.length / total : 0
    let comment = ""
    if (ratio === 0) comment = "Cold hearted... 😿"
    else if (ratio < 0.3) comment = "Hard to impress? 😼"
    else if (ratio < 0.7) comment = "You have good taste! 😺"
    else if (ratio < 1) comment = "A true Cat Lover! 😻"
    else comment = "Maximum Cat Energy! 😻🚀"

    return (
        // Changed class name from "app results" to "results-view" to separate background concerns
        <div className="results-view">
            <canvas ref={canvasRef} className="rain-canvas" />
            <div className="results-content">
                <h1>Your Cat Preferences</h1>
                <p className="result-comment">{comment}</p>
                <p className="result-count">You liked {liked.length} out of {total} cats.</p>
                <ResultsGrid liked={liked} />
                <button onClick={() => window.location.reload()}>Run Again</button>
            </div>
        </div>
    )
}

function ResultsGrid({ liked }) {
    if (liked.length === 0) return <div style={{ height: '200px' }}></div>
    return (
        <div className="liked-grid">
            {liked.map(cat => (
                <div key={cat.id} className="result-tile">
                    <img src={cat.url} alt="" />
                </div>
            ))}
        </div>
    )
}