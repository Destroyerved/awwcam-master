package app.awwcam.nativecamera

import app.awwcam.nativecamera.imaging.FilmProfileParser
import app.awwcam.nativecamera.imaging.computational.FastToneLut
import app.awwcam.nativecamera.imaging.computational.boxBlur3x3Into
import app.awwcam.nativecamera.imaging.computational.boxBlur3x3TwiceInto
import app.awwcam.nativecamera.imaging.gl.GaussianBlurKernel
import app.awwcam.nativecamera.sync.readChunkFully
import app.awwcam.nativecamera.sync.skipFully
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayInputStream
import java.io.File
import java.io.InputStream
import kotlin.math.abs
import kotlin.math.pow
import kotlin.random.Random

class PerformanceHelpersTest {

    @Test
    fun `gaussian blur weights are normalized, symmetric and radius limited`() {
        val weights = GaussianBlurKernel.weightsForRadius(8f)
        assertEquals(GaussianBlurKernel.WEIGHT_COUNT, weights.size)
        val sum = weights.sum()
        assertEquals(1f, sum, 1e-5f)
        for (i in 0 until GaussianBlurKernel.MAX_HALF_TAPS) {
            val mirror = GaussianBlurKernel.WEIGHT_COUNT - 1 - i
            assertEquals(weights[i], weights[mirror], 1e-6f)
        }
        assertTrue(weights[GaussianBlurKernel.MAX_HALF_TAPS] > 0f)

        // Radius 1 only reaches one pixel away.
        val narrow = GaussianBlurKernel.weightsForRadius(1f)
        assertEquals(0f, narrow[0], 0f)
        assertTrue(narrow[GaussianBlurKernel.MAX_HALF_TAPS - 1] > 0f)
        assertEquals(1f, narrow.sum(), 1e-5f)

        // Radius clamps to MAX_RADIUS so huge blur requests reuse the same kernel.
        assertArrayEquals(
            GaussianBlurKernel.weightsForRadius(GaussianBlurKernel.MAX_RADIUS),
            GaussianBlurKernel.weightsForRadius(500f),
            0f
        )
        assertArrayEquals(
            GaussianBlurKernel.weightsForRadius(0.1f),
            GaussianBlurKernel.weightsForRadius(1f),
            0f
        )
    }

    @Test
    fun `fast tone LUT approximates pow within interpolation tolerance`() {
        for (power in listOf(0f, 0.5f, 1f, 1.5f, 2f, 4f)) {
            val lut = FastToneLut.buildUnitPowerLut(power)
            for (step in 0..1000) {
                val x = step / 1000f
                val expected = x.pow(power)
                val actual = FastToneLut.applyUnitPowerLut(x, lut)
                assertTrue(
                    "power=$power x=$x expected=$expected actual=$actual",
                    abs(expected - actual) < 2e-3f
                )
            }
        }
        val lut = FastToneLut.buildUnitPowerLut(2f)
        assertEquals(0f, FastToneLut.applyUnitPowerLut(-1f, lut), 1e-5f)
        assertEquals(1f, FastToneLut.applyUnitPowerLut(2f, lut), 1e-5f)
    }

    @Test
    fun `box blur x3 matches naive reference for normal and degenerate sizes`() {
        val rng = Random(7)
        val cases = listOf(7 to 5, 5 to 7, 1 to 1, 1 to 6, 6 to 1, 2 to 2, 3 to 3, 4 to 4, 8 to 3)
        for ((w, h) in cases) {
            val src = FloatArray(w * h) { rng.nextFloat() * 4f - 2f }
            val expected = naiveBoxBlur(src, w, h)
            val actual = FloatArray(src.size)
            boxBlur3x3Into(src, w, h, actual)
            assertFloatArraysClose("x3 ${w}x$h", expected, actual, 2e-5f)

            // In-place must equal out-of-place.
            val inPlace = src.copyOf()
            boxBlur3x3Into(inPlace, w, h, inPlace)
            assertFloatArraysClose("x3 in-place ${w}x$h", actual, inPlace, 0f)
        }
    }

    @Test
    fun `double box blur matches applying blur twice, including in-place and tiny sizes`() {
        val rng = Random(11)
        val cases = listOf(7 to 5, 5 to 7, 1 to 1, 1 to 6, 6 to 1, 2 to 2, 3 to 3, 4 to 4, 8 to 3, 9 to 9)
        for ((w, h) in cases) {
            val src = FloatArray(w * h) { rng.nextFloat() }
            val expected = naiveBoxBlur(naiveBoxBlur(src, w, h), w, h)

            // Compare against two calls of the optimized single pass as well.
            val once = FloatArray(src.size)
            val twice = FloatArray(src.size)
            boxBlur3x3Into(src, w, h, once)
            boxBlur3x3Into(once, w, h, twice)

            val actual = FloatArray(src.size)
            boxBlur3x3TwiceInto(src, w, h, actual)
            assertFloatArraysClose("twice naive ${w}x$h", expected, actual, 4e-5f)
            assertFloatArraysClose("twice two-pass ${w}x$h", twice, actual, 2e-5f)

            // In-place aliasing must be supported.
            val inPlace = src.copyOf()
            boxBlur3x3TwiceInto(inPlace, w, h, inPlace)
            assertFloatArraysClose("twice in-place ${w}x$h", actual, inPlace, 0f)
        }
    }

    @Test
    fun `film profile normalization repairs malformed tint and leak vectors`() {
        val candidates = listOf(
            File("src/main/assets/film_profiles.json"),
            File("app/src/main/assets/film_profiles.json")
        )
        val assetFile = candidates.firstOrNull { it.exists() }
            ?: error("Could not locate src/main/assets/film_profiles.json from ${File(".").absolutePath}")
        val profile = FilmProfileParser.parseCatalog(assetFile.readText()).profiles.first()

        val broken = profile.copy(
            shadowTint = listOf(0.4f),
            highlightTint = emptyList(),
            halation = profile.halation.copy(color = listOf(0.9f, 0.2f)),
            lightLeak = profile.lightLeak.copy(color = listOf(1f, 2f, 3f, 4f), corner = 99)
        )
        val normalized = FilmProfileParser.normalize(broken)

        assertEquals(listOf(0.4f, 0f, 0f), normalized.shadowTint)
        assertEquals(listOf(0f, 0f, 0f), normalized.highlightTint)
        assertEquals(listOf(0.9f, 0.2f, 0.12f), normalized.halation.color)
        assertEquals(listOf(1f, 2f, 3f), normalized.lightLeak.color)
        assertEquals(3, normalized.lightLeak.corner)

        val emptyLeak = FilmProfileParser.normalize(
            profile.copy(lightLeak = profile.lightLeak.copy(color = emptyList(), corner = -5))
        )
        assertEquals(listOf(1f, 0.45f, 0.15f), emptyLeak.lightLeak.color)
        assertEquals(0, emptyLeak.lightLeak.corner)

        // A valid profile must survive normalization unchanged.
        assertEquals(profile, FilmProfileParser.normalize(profile))

        var threw = false
        try {
            FilmProfileParser.normalize(profile.copy(colorMatrix = listOf(1f, 0f, 0f)))
        } catch (_: IllegalArgumentException) {
            threw = true
        }
        assertTrue("Expected malformed color matrix to be rejected", threw)
    }

    @Test
    fun `chunk reader and skip helpers tolerate short reads`() {
        val data = ByteArray(10_000) { (it % 251).toByte() }
        val shortReader = object : InputStream() {
            private val delegate = ByteArrayInputStream(data)
            override fun read(): Int = delegate.read()
            override fun read(b: ByteArray, off: Int, len: Int): Int {
                if (len <= 0) return 0
                return delegate.read(b, off, minOf(len, 7))
            }
        }

        val chunkSize = 1024
        val buffer = ByteArray(chunkSize)
        val collected = ArrayList<Byte>()
        var chunks = 0
        while (true) {
            val read = readChunkFully(shortReader, buffer, chunkSize)
            if (read <= 0) break
            chunks++
            for (i in 0 until read) collected.add(buffer[i])
            if (read < chunkSize) break
        }
        assertTrue("Expected more than one chunk", chunks > 1)
        assertArrayEquals(data, collected.toByteArray())

        // skipFully must work when skip() returns 0 (e.g. pipe-like streams).
        val noSkipStream = object : InputStream() {
            private val delegate = ByteArrayInputStream(data)
            override fun read(): Int = delegate.read()
            override fun read(b: ByteArray, off: Int, len: Int): Int = delegate.read(b, off, minOf(len, 3))
            override fun skip(n: Long): Long = 0L
        }
        skipFully(noSkipStream, 1234L)
        val next = ByteArray(16)
        assertEquals(16, readChunkFully(noSkipStream, next, 16))
        assertArrayEquals(data.copyOfRange(1234, 1250), next)

        assertFalse(data.isEmpty())
    }

    private fun naiveBoxBlur(src: FloatArray, width: Int, height: Int): FloatArray {
        val out = FloatArray(width * height)
        for (y in 0 until height) {
            for (x in 0 until width) {
                var sum = 0f
                for (dy in -1..1) {
                    val yy = (y + dy).coerceIn(0, height - 1)
                    for (dx in -1..1) {
                        val xx = (x + dx).coerceIn(0, width - 1)
                        sum += src[yy * width + xx]
                    }
                }
                out[y * width + x] = sum / 9f
            }
        }
        return out
    }

    private fun assertFloatArraysClose(
        label: String,
        expected: FloatArray,
        actual: FloatArray,
        tolerance: Float
    ) {
        assertEquals("$label size", expected.size, actual.size)
        for (i in expected.indices) {
            val diff = abs(expected[i] - actual[i])
            assertTrue(
                "$label index $i expected=${expected[i]} actual=${actual[i]} diff=$diff",
                diff <= tolerance
            )
        }
    }
}
