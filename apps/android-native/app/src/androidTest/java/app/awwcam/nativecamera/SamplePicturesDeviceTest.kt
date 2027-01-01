package app.awwcam.nativecamera

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.util.Log
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import app.awwcam.nativecamera.imaging.CameraFormats
import app.awwcam.nativecamera.imaging.EditRecipe
import app.awwcam.nativecamera.imaging.FilmProfile
import app.awwcam.nativecamera.imaging.FilmProfileParser
import app.awwcam.nativecamera.imaging.PrintFrame
import app.awwcam.nativecamera.imaging.gl.FilmEglRenderer
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File
import kotlin.math.abs
import kotlin.math.roundToInt

/**
 * Develops one scene with every look and every camera. The results are the pictures in
 * packages/film-profiles/pictures; docs/ANDROID_CAMERA.md says how to bring them there.
 */
@RunWith(AndroidJUnit4::class)
class SamplePicturesDeviceTest {

    private val context: Context = InstrumentationRegistry.getInstrumentation().targetContext
    private val profiles: List<FilmProfile> = run {
        fun read(asset: String) = context.assets.open(asset).bufferedReader().use { it.readText() }
        val cameras = FilmProfileParser.parseCameras(read("cameras.json"))
        FilmProfileParser.parseCatalog(read("film_profiles.json")).profiles + cameras.looks + cameras.cameras
    }

    @Test
    fun everyLookGivesAPictureOfItsOwn() = develop(profiles.filter { it.camera == null })

    @Test
    fun everyCameraGivesAPictureOfItsOwn() = develop(profiles.filter { it.camera != null })

    private fun develop(chosen: List<FilmProfile>) = runBlocking {
        val scene = loadScene()
        val folder = context.getExternalFilesDir("samples")!!
        val seen = mutableMapOf<String, IntArray>()

        for (profile in chosen) {
            val shot = if (profile.camera == null) lookScene(scene) else cameraScene(scene, shapeOf(profile))
            val photo = FilmEglRenderer.renderBitmap(shot, profile, EditRecipe(filmProfileId = profile.id))
            val print = PrintFrame.of(profile.camera?.frame)?.print(photo) ?: photo
            File(folder, "${profile.id}.png").outputStream().use {
                print.shrunkTo(if (profile.camera == null) LOOK_SIZE else CAMERA_SIZE).compress(Bitmap.CompressFormat.PNG, 100, it)
            }
            assertEquals("${profile.id} changed its shape", shapeOf(profile), photo.width.toFloat() / photo.height, 0.01f)

            val colors = thumbnail(photo)
            val change = distance(colors, thumbnail(shot))
            Log.i(TAG, "${profile.id}: ${photo.width}x${photo.height}, $change away from the plain photo")
            assertTrue("${profile.id} does nothing ($change)", change > if (profile.category == "natural") 0.2 else 2.0)
            seen.forEach { (other, pixels) ->
                assertTrue("${profile.id} and $other look the same", distance(colors, pixels) > 0.8)
            }
            seen[profile.id] = colors
        }
    }

    /** The table from the demo of the web app. */
    private fun loadScene(): Bitmap =
        InstrumentationRegistry.getInstrumentation().context.assets.open("table.webp").use(BitmapFactory::decodeStream)
            .copy(Bitmap.Config.ARGB_8888, false)

    /** The part of the scene that the pictures of all looks show. */
    private fun lookScene(scene: Bitmap): Bitmap = Bitmap.createBitmap(scene, 600, 440, 900, 900)

    /** More of it for the cameras, in their own shape and with about as many pixels as a phone has. */
    private fun cameraScene(scene: Bitmap, shape: Float): Bitmap {
        val wide = (1_200 * shape).roundToInt().coerceAtMost(scene.width)
        val high = (wide / shape).roundToInt()
        val cut = Bitmap.createBitmap(scene, (1_010 - wide / 2).coerceIn(0, scene.width - wide), 300, wide, high)
        return Bitmap.createScaledBitmap(cut, wide * 2, high * 2, true)
    }

    private fun shapeOf(profile: FilmProfile): Float = when {
        profile.camera == null -> 1f
        // As on a phone that is held upright
        else -> CameraFormats.sceneCropRatio(profile.format, sceneIsPortrait = true)!!
    }

    private fun Bitmap.shrunkTo(longEdge: Int): Bitmap {
        val scale = longEdge.toFloat() / maxOf(width, height)
        // In two steps, because one large step would skip pixels.
        val half = Bitmap.createScaledBitmap(
            this, (width * scale * 2).roundToInt(), (height * scale * 2).roundToInt(), true
        )
        return Bitmap.createScaledBitmap(half, (width * scale).roundToInt(), (height * scale).roundToInt(), true)
    }

    private fun thumbnail(picture: Bitmap): IntArray {
        // The middle, which is in the picture of every shape
        val side = picture.height / 2
        val square = Bitmap.createBitmap(picture, (picture.width - side) / 2, (picture.height - side) / 2, side, side)
        val small = Bitmap.createScaledBitmap(square, 24, 24, true)
        return IntArray(24 * 24).also { small.getPixels(it, 0, 24, 0, 0, 24, 24) }
    }

    /** Average difference per color, from 0 to 255. */
    private fun distance(a: IntArray, b: IntArray): Double = a.indices.sumOf { i ->
        abs(Color.red(a[i]) - Color.red(b[i])) +
            abs(Color.green(a[i]) - Color.green(b[i])) +
            abs(Color.blue(a[i]) - Color.blue(b[i]))
    } / (3.0 * a.size)

    private companion object {
        const val TAG = "SamplePictures"
        const val LOOK_SIZE = 360
        const val CAMERA_SIZE = 720
    }
}
