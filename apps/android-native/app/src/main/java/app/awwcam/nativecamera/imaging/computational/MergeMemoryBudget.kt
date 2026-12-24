package app.awwcam.nativecamera.imaging.computational

import kotlin.math.sqrt

/** Kinds of multi-frame merge, with the peak heap they need per output pixel. */
enum class MergeKind {
    /** Night and noise reduction: every frame (4 bytes), its luma (2 bytes) and the result. */
    BURST {
        override fun bytesPerPixel(frames: Int) = 4 * frames + maxOf(2 * frames + 4, 12)
    },

    /** HDR: every frame plus the result; weights only live for a few rows at a time. */
    HDR {
        override fun bytesPerPixel(frames: Int) = 4 * frames + 4
    };

    abstract fun bytesPerPixel(frames: Int): Int
}

/**
 * Decides how much frames must shrink for a merge to fit in memory. A slightly
 * smaller night photo is far better than an out-of-memory error and no photo.
 */
object MergeMemoryBudget {
    private const val USABLE_SHARE = 0.85

    fun scaleFor(kind: MergeKind, frames: Int, width: Int, height: Int, freeHeapBytes: Long): Float {
        val needed = kind.bytesPerPixel(frames).toLong() * width * height
        val usable = freeHeapBytes * USABLE_SHARE
        return if (needed <= usable) 1f else sqrt(usable / needed).toFloat()
    }

    /** Heap this process can still grow into. */
    fun freeHeapBytes(runtime: Runtime = Runtime.getRuntime()): Long =
        runtime.maxMemory() - (runtime.totalMemory() - runtime.freeMemory())
}
