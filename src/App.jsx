import { useState, useEffect, useRef } from 'react'

const TOTAL_CATS = 12
const SWIPE_DISTANCE = 120
const SWIPE_VELOCITY = 0.5

function makeCats() {
    return Array.from({ length: TOTAL_CATS }, (_, i) => ({
        id: i,
        url: `https://cataas.com/cat?random=${Math.random()}`
    }))
}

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

    const start = useRef({ x: 0, y: 0, time: 0 })

    // idle hint
    const [showHint, setShowHint] = useState(false)
    const idleTimer = useRef(null)

    const current = cats[index]

    // Build visible stack (top first)
    const stack = [
        cats[index],
        cats[index + 1],
        cats[index + 2],
        cats[index + 3]
    ].filter(Boolean)

    // Preload upcoming
    useEffect(() => {
        stack.slice(1).forEach(c => {
            const img = new Image()
            img.src = c.url
        })
    }, [index])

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

    function commitSwipe(type) {
        setLocked(true)
        setFlyDir(type)
        setPop(type)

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

    // RESULTS
    if (index >= cats.length) {
        return <Results liked={liked} total={cats.length} />
    }

    return (
        <div className="app">

            <div className="zone zone-like">LIKE</div>
            <div className="zone zone-nope">NOPE</div>

            {/* STACK */}
            <div className="stack">
                {stack.map((cat, i) => {
                    const isTop = i === 0

                    let style = { "--stack-index": i }

                    // Handle top-card transforms separately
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
                            onTouchMove={isTop ? e => handleMove(e.touches[0].clientY) : undefined}
                            onTouchEnd={isTop ? handleEnd : undefined}
                        >
                            <img src={cat.url} draggable="false" alt="" />
                        </div>
                    )
                })}
            </div>

            {/* POP ICON */}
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



// ================= RESULTS =================

function Results({ liked, total }) {
    const [progress, setProgress] = useState(0)

    // loading bar animation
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
        <div className="app">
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


// ---------- Individual grid with per-image loaders ----------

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
            {(!loaded || showSkeleton) && <div className="tile-skeleton"><div className="spinner" /></div>}
            <img
                src={url}
                alt=""
                style={{ display: loaded && !showSkeleton ? "block" : "none" }}
                onLoad={() => setLoaded(true)}
            />
        </div>
    )
}
