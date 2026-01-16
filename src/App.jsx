import { useState, useEffect, useRef } from 'react'

const TOTAL_CATS = 12
const SWIPE_DISTANCE = 120
const SWIPE_VELOCITY = 0.5

// ─── Background grid settings ────────────────────────────────
const GRID_COLS = 40
const GRID_ROWS = 24
const BASE_OPACITY = 0.06
const NOISE_SPEED = 0.0008  // Very slow for gentle breathing
const NOISE_SCALE = 0.004   // Low for large, smooth areas
const NOISE_AMPLITUDE = 0.08  // Subtle variation: opacity from ~0.02 to ~0.14
const MOUSE_RADIUS = 180
const REPEL_STRENGTH = 2.6
const SPRING_STRENGTH = 0.07
const DAMPING = 0.88
const SHOCKWAVE_SPEED = 10  // Slower for visible interaction
const SHOCKWAVE_STRENGTH = 3.2
const SHOCKWAVE_WIDTH = 60  // Ring thickness for push effect

function makeCats() {
    return Array.from({ length: TOTAL_CATS }, (_, i) => ({
        id: i,
        url: `https://cataas.com/cat?random=${Math.random()}`
    }))
}

// ─── Simplex Noise implementation (smooth replacement for old hash noise) ───
// Based on public domain code by Stefan Gustavson and others
const noise = (function () {
    const module = {};

    function Grad(x, y, z) {
        this.x = x; this.y = y; this.z = z;
    }

    Grad.prototype.dot2 = function (x, y) {
        return this.x * x + this.y * y;
    };

    Grad.prototype.dot3 = function (x, y, z) {
        return this.x * x + this.y * y + this.z * z;
    };

    const grad3 = [
        new Grad(1, 1, 0), new Grad(-1, 1, 0), new Grad(1, -1, 0), new Grad(-1, -1, 0),
        new Grad(1, 0, 1), new Grad(-1, 0, 1), new Grad(1, 0, -1), new Grad(-1, 0, -1),
        new Grad(0, 1, 1), new Grad(0, -1, 1), new Grad(0, 1, -1), new Grad(0, -1, -1)
    ];

    const p = [151, 160, 137, 91, 90, 15, 131, 13, 201, 95, 96, 53, 194, 233, 7, 225, 140, 36, 103, 30, 69, 142,
        8, 99, 37, 240, 21, 10, 23, 190, 6, 148, 247, 120, 234, 75, 0, 26, 197, 62, 94, 252, 219, 203, 117,
        35, 11, 32, 57, 177, 33, 88, 237, 149, 56, 87, 174, 20, 125, 136, 171, 168, 68, 175, 74, 165, 71,
        134, 139, 48, 27, 166, 77, 146, 158, 231, 83, 111, 229, 122, 60, 211, 133, 230, 220, 105, 92, 41,
        55, 46, 245, 40, 244, 102, 143, 54, 65, 25, 63, 161, 1, 216, 80, 73, 209, 76, 132, 187, 208, 89,
        18, 169, 200, 196, 135, 130, 116, 188, 159, 86, 164, 100, 109, 198, 173, 186, 3, 64, 52, 217,
        226, 250, 124, 123, 5, 202, 38, 147, 118, 126, 255, 82, 85, 212, 207, 206, 59, 227, 47, 16, 58,
        17, 182, 189, 28, 42, 223, 183, 170, 213, 119, 248, 152, 2, 44, 154, 163, 70, 221, 153, 101,
        155, 167, 43, 172, 9, 129, 22, 39, 253, 19, 98, 108, 110, 79, 113, 224, 232, 178, 185, 112, 104,
        218, 246, 97, 228, 251, 34, 242, 193, 238, 210, 144, 12, 191, 179, 162, 241, 81, 51, 145, 235,
        249, 14, 239, 107, 49, 192, 214, 31, 181, 199, 106, 157, 184, 84, 204, 176, 115, 121, 50, 45,
        127, 4, 150, 254, 138, 236, 205, 93, 222, 114, 67, 29, 24, 72, 243, 141, 128, 195, 78, 66, 215,
        61, 156, 180];

    const perm = new Array(512);
    const gradP = new Array(512);

    module.seed = function (seed) {
        seed = Math.floor(seed * 65536);
        for (let i = 0; i < 256; i++) {
            let v = p[i] ^ (i % 2 === 1 ? (seed & 255) : ((seed >> 8) & 255));
            perm[i] = perm[i + 256] = v;
            gradP[i] = gradP[i + 256] = grad3[v % 12];
        }
    };

    module.seed(Math.random());

    const F2 = 0.5 * (Math.sqrt(3) - 1);
    const G2 = (3 - Math.sqrt(3)) / 6;

    module.simplex2 = function (xin, yin) {
        let n0, n1, n2;
        const s = (xin + yin) * F2;
        let i = Math.floor(xin + s);
        let j = Math.floor(yin + s);
        const t = (i + j) * G2;
        const x0 = xin - i + t;
        const y0 = yin - j + t;
        let i1, j1;
        if (x0 > y0) {
            i1 = 1; j1 = 0;
        } else {
            i1 = 0; j1 = 1;
        }
        const x1 = x0 - i1 + G2;
        const y1 = y0 - j1 + G2;
        const x2 = x0 - 1 + 2 * G2;
        const y2 = y0 - 1 + 2 * G2;
        i &= 255;
        j &= 255;
        const gi0 = gradP[i + perm[j]];
        const gi1 = gradP[i + i1 + perm[j + j1]];
        const gi2 = gradP[i + 1 + perm[j + 1]];
        let t0 = 0.5 - x0 * x0 - y0 * y0;
        if (t0 < 0) n0 = 0;
        else {
            t0 *= t0;
            n0 = t0 * t0 * gi0.dot2(x0, y0);
        }
        let t1 = 0.5 - x1 * x1 - y1 * y1;
        if (t1 < 0) n1 = 0;
        else {
            t1 *= t1;
            n1 = t1 * t1 * gi1.dot2(x1, y1);
        }
        let t2 = 0.5 - x2 * x2 - y2 * y2;
        if (t2 < 0) n2 = 0;
        else {
            t2 *= t2;
            n2 = t2 * t2 * gi2.dot2(x2, y2);
        }
        return 70 * (n0 + n1 + n2);
    };

    return module;
})();

export default function App() {
    const [cats] = useState(makeCats)
    const [index, setIndex] = useState(0)
    const [liked, setLiked] = useState([])
    const [disliked, setDisliked] = useState([])
    const [pos, setPos] = useState({ x: 0, y: 0 })
    const [dragging, setDragging] = useState(false)
    const [locked, setLocked] = useState(false)
    const [flyDir, setFlyDir] = useState(null)
    const [pop, setPop] = useState(null)

    // Idle hint
    const [showHint, setShowHint] = useState(false)
    const idleTimer = useRef(null)

    const current = cats[index]
    const stack = [
        cats[index],
        cats[index + 1],
        cats[index + 2],
        cats[index + 3]
    ].filter(Boolean)

    // ─── Background canvas logic ────────────────────────────────────
    const canvasRef = useRef(null)
    const particlesRef = useRef([])
    const mouseRef = useRef({ x: -9999, y: -9999, active: false })
    const shockwaveRef = useRef(null) // {x, y, radius, speed, maxRadius, type}

    useEffect(() => {
        const canvas = canvasRef.current
        if (!canvas) return
        const ctx = canvas.getContext('2d')

        const resize = () => {
            canvas.width = window.innerWidth
            canvas.height = window.innerHeight

            // Rebuild grid on resize
            const gw = canvas.width / GRID_COLS
            const gh = canvas.height / GRID_ROWS
            const arr = []
            for (let j = 0; j < GRID_ROWS; j++) {
                for (let i = 0; i < GRID_COLS; i++) {
                    const x = i * gw + gw / 2
                    const y = j * gh + gh / 2
                    arr.push({
                        baseX: x,
                        baseY: y,
                        x,
                        y,
                        vx: 0,
                        vy: 0,
                        phase: Math.random() * Math.PI * 2
                    })
                }
            }
            particlesRef.current = arr
        }

        resize()
        window.addEventListener('resize', resize)

        let raf
        const animate = (time) => {
            raf = requestAnimationFrame(animate)
            ctx.clearRect(0, 0, canvas.width, canvas.height)

            const mx = mouseRef.current.x
            const my = mouseRef.current.y

            particlesRef.current.forEach(p => {
                // Spring back force
                p.vx += (p.baseX - p.x) * SPRING_STRENGTH
                p.vy += (p.baseY - p.y) * SPRING_STRENGTH

                // Mouse repulsion
                if (mouseRef.current.active) {
                    const dx = p.x - mx
                    const dy = p.y - my
                    const dist = Math.hypot(dx, dy)
                    if (dist < MOUSE_RADIUS && dist > 1) {
                        const force = (1 - dist / MOUSE_RADIUS) ** 1.6 * REPEL_STRENGTH
                        p.vx += (dx / dist) * force
                        p.vy += (dy / dist) * force
                    }
                }

                // Shockwave interaction (radial push when ring passes)
                if (shockwaveRef.current) {
                    const sw = shockwaveRef.current
                    const dx = p.x - sw.x
                    const dy = p.y - sw.y
                    const dist = Math.hypot(dx, dy)
                    const ringDiff = Math.abs(dist - sw.radius)
                    if (ringDiff < SHOCKWAVE_WIDTH) {
                        const force = (1 - ringDiff / SHOCKWAVE_WIDTH) ** 1.5 * SHOCKWAVE_STRENGTH
                        p.vx += (dx / dist) * force
                        p.vy += (dy / dist) * force
                    }
                }

                // Damping + integrate
                p.vx *= DAMPING
                p.vy *= DAMPING
                p.x += p.vx
                p.y += p.vy

                // Smooth noise for gentle breathing (simplex returns ~[-1,1], map to [0,1])
                const rawN = noise.simplex2(
                    p.baseX * NOISE_SCALE,
                    p.baseY * NOISE_SCALE + time * NOISE_SPEED + p.phase * 0.2  // Slow flow + per-particle offset
                )
                const n = (rawN + 1) / 2  // Normalize to [0,1]
                const opacity = BASE_OPACITY + n * NOISE_AMPLITUDE

                ctx.globalAlpha = Math.max(0.02, opacity)
                ctx.font = `${Math.min(canvas.width / GRID_COLS, canvas.height / GRID_ROWS) * 0.75}px system-ui`
                ctx.textAlign = 'center'
                ctx.textBaseline = 'middle'
                ctx.fillStyle = '#ffffff'
                ctx.fillText('🐱', p.x, p.y)
            })

            // Draw shockwave ring
            if (shockwaveRef.current) {
                const sw = shockwaveRef.current
                sw.radius += sw.speed
                if (sw.radius > sw.maxRadius) {
                    shockwaveRef.current = null
                } else {
                    const alpha = 0.2 * (1 - sw.radius / sw.maxRadius) ** 1.2
                    ctx.save()
                    ctx.globalAlpha = alpha
                    ctx.strokeStyle = sw.type === 'like' ? '#22c55e' : '#ef4444'
                    ctx.lineWidth = 3
                    ctx.beginPath()
                    ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2)
                    ctx.stroke()
                    ctx.restore()
                }
            }
        }

        raf = requestAnimationFrame(animate)
        return () => {
            cancelAnimationFrame(raf)
            window.removeEventListener('resize', resize)
        }
    }, [])

    // Track mouse/touch position globally (improved for mobile)
    useEffect(() => {
        const onMove = e => {
            mouseRef.current.x = e.clientX
            mouseRef.current.y = e.clientY
            mouseRef.current.active = true
        }
        const onTouchMove = e => {
            if (e.touches.length > 0) {
                mouseRef.current.x = e.touches[0].clientX
                mouseRef.current.y = e.touches[0].clientY
                mouseRef.current.active = true
            }
        }
        const onLeave = () => {
            mouseRef.current.active = false
        }
        window.addEventListener('mousemove', onMove)
        window.addEventListener('touchmove', onTouchMove, { passive: true })
        window.addEventListener('mouseleave', onLeave)
        return () => {
            window.removeEventListener('mousemove', onMove)
            window.removeEventListener('touchmove', onTouchMove)
            window.removeEventListener('mouseleave', onLeave)
        }
    }, [])

    function resetIdleTimer() {
        setShowHint(false)
        clearTimeout(idleTimer.current)
        idleTimer.current = setTimeout(() => setShowHint(true), 10000)
    }

    useEffect(() => {
        resetIdleTimer()
        return () => clearTimeout(idleTimer.current)
    }, [])

    function handleStart(x, y) {
        if (locked) return
        resetIdleTimer()
        start.current = { x, y, time: Date.now() }
        setDragging(true)
    }

    function handleMove(x, y) {
        if (!dragging || locked) return
        setPos({ x: x - start.current.x, y: y - start.current.y })
    }

    function handleEnd() {
        if (!dragging || locked) return
        setDragging(false)
        const dx = pos.x
        const dt = Date.now() - start.current.time
        const velocity = Math.abs(dx / dt)
        if (dx > SWIPE_DISTANCE || (dx > 20 && velocity > SWIPE_VELOCITY)) {
            commitSwipe("like")
        } else if (dx < -SWIPE_DISTANCE || (dx < -20 && velocity > SWIPE_VELOCITY)) {
            commitSwipe("nope")
        } else {
            setPos({ x: 0, y: 0 })
        }
    }

    const start = useRef({ x: 0, y: 0, time: 0 })

    function commitSwipe(type) {
        setLocked(true)
        setFlyDir(type)
        setPop(type)

        // Launch slow shockwave
        shockwaveRef.current = {
            x: window.innerWidth / 2,
            y: window.innerHeight / 2,
            radius: 40,
            speed: SHOCKWAVE_SPEED,
            maxRadius: Math.hypot(window.innerWidth, window.innerHeight) * 0.8,
            type
        }

        setTimeout(() => {
            if (type === "like") setLiked(prev => [...prev, current])
            else setDisliked(prev => [...prev, current])
            setFlyDir(null)
            setPop(null)
            setPos({ x: 0, y: 0 })
            setIndex(prev => prev + 1)
            setLocked(false)
        }, 350)
    }

    // Preload next images
    useEffect(() => {
        stack.slice(1).forEach(c => {
            const img = new Image()
            img.src = c.url
        })
    }, [index])

    if (index >= cats.length) {
        return <Results liked={liked} total={cats.length} />
    }

    return (
        <div className="app">
            {/* ─── BACKGROUND ─── lowest layer ─── */}
            <canvas
                ref={canvasRef}
                className="bg-canvas"
            />
            {/* Classic desktop side zones */}
            <div className="zone zone-nope">NOPE</div>
            <div className="zone zone-like">LIKE</div>

            {/* Mobile-only floating badges – always in root level */}
            <div className="mobile-zones">
                <div className="mobile-badge mobile-like">LIKE</div>
                <div className="mobile-badge mobile-nope">NOPE</div>
            </div>

            {/* STACK */}
            <div className="stack">
                {stack.map((cat, i) => {
                    const isTop = i === 0
                    let style = { "--stack-index": i }

                    if (isTop) {
                        style.transform = `translate(${pos.x}px, ${pos.y}px) rotate(${pos.x * 0.04}deg)`
                        style.transition = dragging ? "none" : "transform 0.18s ease-out"

                        if (flyDir === "like") {
                            style.transform = `translate(120vw, ${pos.y}px) rotate(25deg)`
                            style.transition = "transform 0.35s ease-in"
                        }
                        if (flyDir === "nope") {
                            style.transform = `translate(-120vw, ${pos.y}px) rotate(-25deg)`
                            style.transition = "transform 0.35s ease-in"
                        }
                    }

                    return (
                        <div
                            key={cat.id}
                            className={`card stack-card ${isTop ? "top-card" : ""}`}
                            style={style}
                            onMouseDown={isTop ? e => handleStart(e.clientX, e.clientY) : undefined}
                            onMouseMove={isTop ? e => handleMove(e.clientX, e.clientY) : undefined}
                            onMouseUp={isTop ? handleEnd : undefined}
                            onMouseLeave={isTop ? handleEnd : undefined}
                            onTouchStart={isTop ? e => handleStart(e.touches[0].clientX, e.touches[0].clientY) : undefined}
                            onTouchMove={isTop ? e => handleMove(e.touches[0].clientX, e.touches[0].clientY) : undefined}
                            onTouchEnd={isTop ? handleEnd : undefined}
                        >
                            <img src={cat.url} draggable="false" alt="" />
                        </div>
                    )
                })}
            </div>

            {/* POP ICON – topmost layer, non-interactive */}
            {pop && (
                <div className={`pop pop-${pop}`}>
                    {pop === "like" ? "❤" : "✕"}
                </div>
            )}

            {/* IDLE HINT */}
            {showHint && (
                <div className="hint">
                    Swipe right to like · Swipe left to skip
                </div>
            )}

            <p className="counter">{index + 1} / {cats.length}</p>
        </div>
    )
}


function Results({ liked, total }) {
    const [progress, setProgress] = useState(0)

    useEffect(() => {
        let p = 0
        const t = setInterval(() => {
            p += 5
            if (p >= 100) {
                p = 100
                clearInterval(t)
            }
            setProgress(p)
        }, 50)
        return () => clearInterval(t)
    }, [])

    const percentage = Math.round((liked.length / total) * 100)
    let comment
    if (percentage === 0) comment = "Cold as a cucumber. Not impressed by cats."
    else if (percentage < 30) comment = "Selective taste. Only special cats pass."
    else if (percentage < 70) comment = "Balanced feline appreciation."
    else if (percentage < 100) comment = "Certified cat lover."
    else comment = "You have become one with the cats."

    return (
        <div className="app results">
            <h1>Your Cat Preferences</h1>
            <div className="comment">{comment}</div>
            <p>You liked {liked.length} out of {total} cats.</p>
            <div className="progress-wrap">
                <div className="progress-bar" style={{ width: `${progress}%` }} />
            </div>
            <ResultsGrid liked={liked} loading={progress < 100} />
            {progress === 100 && (
                <button onClick={() => window.location.reload()}>
                    Run Again
                </button>
            )}
        </div>
    )
}

function ResultsGrid({ liked, loading }) {
    return (
        <div className="liked-grid">
            {liked.map(cat => (
                <ResultTile key={cat.id} url={cat.url} showSkeleton={loading} />
            ))}
        </div>
    )
}

function ResultTile({ url, showSkeleton }) {
    const [loaded, setLoaded] = useState(false)
    return (
        <div className="result-tile">
            {(!loaded || showSkeleton) && (
                <div className="tile-skeleton">
                    <div className="spinner" />
                </div>
            )}
            <img
                src={url}
                alt=""
                style={{ display: loaded && !showSkeleton ? "block" : "none" }}
                onLoad={() => setLoaded(true)}
            />
        </div>
    )
}