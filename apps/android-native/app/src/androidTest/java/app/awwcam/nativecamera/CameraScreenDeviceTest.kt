package app.awwcam.nativecamera

import android.Manifest
import android.app.UiAutomation
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Rect
import android.hardware.camera2.CaptureRequest
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.SystemClock
import android.util.Log
import android.view.InputDevice
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.accessibility.AccessibilityNodeInfo
import androidx.lifecycle.ViewModelProvider
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import app.awwcam.nativecamera.camera.capabilities.LensCapability
import app.awwcam.nativecamera.camera.controller.CaptureFormat
import app.awwcam.nativecamera.camera.controller.CaptureMode
import app.awwcam.nativecamera.data.db.PhotoEntity
import app.awwcam.nativecamera.imaging.CameraFormats
import app.awwcam.nativecamera.imaging.FilmProfile
import app.awwcam.nativecamera.imaging.gl.LiveFilmPreviewView
import app.awwcam.nativecamera.ui.MainActivity
import app.awwcam.nativecamera.ui.MainViewModel
import app.awwcam.nativecamera.ui.camera.CAPTURE_DECK
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File
import java.util.concurrent.atomic.AtomicReference

/**
 * Drives the real camera screen on a device or emulator. Run with
 * `./gradlew :app:connectedDebugAndroidTest`.
 */
@RunWith(AndroidJUnit4::class)
class CameraScreenDeviceTest {

    private val automation: UiAutomation =
        InstrumentationRegistry.getInstrumentation().uiAutomation
    private lateinit var scenario: ActivityScenario<MainActivity>
    private lateinit var viewModel: MainViewModel
    private var width = 0
    private var height = 0

    @Before
    fun openCamera() {
        val pkg = InstrumentationRegistry.getInstrumentation().targetContext.packageName
        listOf(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO).forEach {
            automation.grantRuntimePermission(pkg, it)
        }
        scenario = ActivityScenario.launch(MainActivity::class.java)
        scenario.onActivity { activity ->
            viewModel = ViewModelProvider(activity)[MainViewModel::class.java]
            width = activity.resources.displayMetrics.widthPixels
            height = activity.resources.displayMetrics.heightPixels
        }
        waitUntil("camera to bind") { viewModel.isCameraBound.value }
        onMain {
            viewModel.updateCameraParameters {
                it.copy(captureMode = CaptureMode.PHOTO, captureFormat = CaptureFormat.JPEG, zoomRatio = 1f)
            }
        }
        SystemClock.sleep(1_500)
    }

    @After
    fun close() {
        scenario.close()
    }

    @Test
    fun pinchingOutZoomsIn() {
        useLens("zoom") { it.zoomRatioRange.max >= 2f }

        pinch(startGap = 200f, endGap = 600f)

        val zoom = viewModel.cameraParams.value.zoomRatio
        assertTrue("Pinching out should zoom in, but zoom is $zoom", zoom > 1.5f)
    }

    @Test
    fun swipingWalksThroughTheLooks() {
        val looks = viewModel.looks.value
        onMain { viewModel.selectFilmProfile(looks.first()) }
        swipe(from = 0.8f, to = 0.2f)
        waitUntil("the next look") { viewModel.cameraParams.value.filmProfileId == looks[1].id }

        swipe(from = 0.2f, to = 0.8f)
        waitUntil("the first look again") { viewModel.cameraParams.value.filmProfileId == looks.first().id }

        // Before the first look there is "no look", and picking one brings the colours back.
        swipe(from = 0.2f, to = 0.8f)
        waitUntil("no look") { viewModel.cameraParams.value.filmStrength == 0f }
        onMain { viewModel.selectFilmProfile(looks[2]) }
        assertTrue(viewModel.cameraParams.value.filmStrength > 0f)
    }

    @Test
    fun pinchingNeverChangesTheCaptureMode() {
        pinch(startGap = 200f, endGap = 700f)
        assertEquals(CaptureMode.PHOTO, viewModel.cameraParams.value.captureMode)
    }

    @Test
    fun separateLensTakesAPhoto() {
        // Some phones list a lens but refuse to open it on its own.
        useLens("separate lenses") { it.isPhysical }
        val photo = takePhoto()
        assertTrue(photo.width > 0)
    }

    @Test
    fun rawPhotoIsUprightLikeANormalPhoto() {
        // Android's DNG writer needs this value; the emulator's back camera does not report it.
        useLens("RAW") {
            it.supportsRawSensor &&
                CaptureRequest.CONTROL_POST_RAW_SENSITIVITY_BOOST.name in it.supportedRequestKeys
        }

        val normal = takePhoto()
        onMain { viewModel.updateCameraParameters { it.copy(captureFormat = CaptureFormat.RAW_PLUS_JPEG) } }
        SystemClock.sleep(2_500)
        val raw = takePhoto()

        assertNotNull("No DNG was saved", raw.dngPath)
        assertEquals(
            "RAW photo came out ${raw.width}x${raw.height}, normal photo ${normal.width}x${normal.height}",
            normal.height > normal.width,
            raw.height > raw.width
        )
    }

    @Test
    fun photoTakenSidewaysIsSavedSideways() {
        onMain { viewModel.cameraController.setDeviceRotation(270) }
        val photo = takePhoto()
        assertTrue("Sideways photo is ${photo.width}x${photo.height}", photo.width > photo.height)
    }

    @Test
    fun videoIsRecordedWithTheSelectedFilm() {
        val films = viewModel.filmProfiles.value
        val clips = listOf(films.first { !it.monochrome }, films.first { it.monochrome }).map(::recordClip)
        val (colour, mono) = readFrames(clips)

        assertTrue("Clip is ${mono.width}x${mono.height}, expected upright", mono.height > mono.width)
        val colourfulness = colourfulness(colour) to colourfulness(mono)
        Log.i("CameraScreenDeviceTest", "Colourfulness of colour and mono clips: $colourfulness")
        assertTrue(
            "Colour and black-and-white films gave the same clip: $colourfulness",
            colourfulness.first > 2 * colourfulness.second
        )
    }

    @Test
    fun videoTakenSidewaysIsSavedSideways() {
        onMain { viewModel.cameraController.setDeviceRotation(270) }
        val frame = readFrames(listOf(recordClip(viewModel.filmProfiles.value.first()))).single()
        assertTrue("Sideways clip is ${frame.width}x${frame.height}", frame.width > frame.height)
    }

    @Test
    fun everyFormatIsShownWholeAboveTheControls() {
        for (mode in listOf(CaptureMode.PHOTO, CaptureMode.VIDEO)) {
            for (ratio in listOf("4:3", "3:2", "16:9", "1:1", "4:5", "2.39:1")) {
                onMain {
                    viewModel.updateCameraParameters { it.copy(captureMode = mode).withAspectRatio(ratio) }
                }
                SystemClock.sleep(1_000)
                val view = viewfinderBounds()
                val controls = topOf(CAPTURE_DECK)
                assertEquals("$mode $ratio: $view", shapeOf(ratio), view.width().toFloat() / view.height(), 0.02f)
                assertTrue("$mode $ratio: $view goes behind the controls at $controls", view.bottom <= controls)
            }
        }
    }

    @Test
    fun photosAreSavedInTheChosenFormat() {
        for (ratio in listOf("3:2", "1:1", "16:9", "2.39:1")) {
            onMain { viewModel.updateCameraParameters { it.withAspectRatio(ratio) } }
            val photo = takePhoto()
            assertEquals(
                "$ratio photo is ${photo.width}x${photo.height}",
                shapeOf(ratio), photo.width.toFloat() / photo.height, 0.02f
            )
        }
    }

    @Test
    fun videosAreRecordedInTheChosenFormat() {
        val film = viewModel.filmProfiles.value.first()
        val ratios = listOf("4:3", "1:1", "2.39:1")
        val clips = ratios.map { recordClip(film, it) }
        readFrames(clips).forEachIndexed { i, frame ->
            assertEquals(
                "${ratios[i]} clip is ${frame.width}x${frame.height}",
                shapeOf(ratios[i]), frame.width.toFloat() / frame.height, 0.03f
            )
        }
    }

    @Test
    fun aPickedFormatSurvivesChangingFilms() {
        val films = viewModel.filmProfiles.value
        val matching = films.first { it.format == "3:2" }
        val other = films.first { it.format == "4:3" }
        onMain {
            viewModel.selectFilmProfile(matching)
            viewModel.updateCameraParameters { it.withAspectRatio("3:2") }
            viewModel.selectFilmProfile(other)
        }
        assertEquals("3:2", viewModel.cameraParams.value.aspectRatio)
    }

    /** Width / height a format has while the phone is held upright. */
    private fun shapeOf(ratio: String) = CameraFormats.sceneCropRatio(ratio, sceneIsPortrait = true)!!

    private fun viewfinderBounds(): Rect {
        val bounds = Rect()
        scenario.onActivity { activity ->
            fun find(view: View): View? = when (view) {
                is LiveFilmPreviewView -> view
                is ViewGroup -> (0 until view.childCount).firstNotNullOfOrNull { find(view.getChildAt(it)) }
                else -> null
            }
            val at = IntArray(2)
            val view = find(activity.window.decorView)!!.apply { getLocationOnScreen(at) }
            bounds.set(at[0], at[1], at[0] + view.width, at[1] + view.height)
        }
        return bounds
    }

    private fun topOf(description: String): Int {
        // Compose does not answer findAccessibilityNodeInfosByText, so look through the tree.
        fun find(node: AccessibilityNodeInfo?): AccessibilityNodeInfo? = when {
            node == null -> null
            node.contentDescription?.toString() == description -> node
            else -> (0 until node.childCount).firstNotNullOfOrNull { find(node.getChild(it)) }
        }
        val bounds = Rect()
        waitUntil("\"$description\" on screen") {
            find(automation.rootInActiveWindow)?.getBoundsInScreen(bounds) != null
        }
        return bounds.top
    }

    /** Records a short clip with [film]. */
    private fun recordClip(film: FilmProfile, ratio: String = "16:9"): Uri {
        onMain {
            viewModel.selectFilmProfile(film)
            viewModel.updateCameraParameters {
                it.copy(captureMode = CaptureMode.VIDEO, filmStrength = 1f).withAspectRatio(ratio)
            }
        }
        SystemClock.sleep(3_000)
        waitUntil("camera to bind") { viewModel.isCameraBound.value }

        val result = AtomicReference<Pair<Uri?, Throwable?>?>()
        onMain {
            viewModel.cameraController.startVideoRecording(withAudio = false) { uri, error ->
                result.set(uri to error)
            }
        }
        // Emulators can need half a minute for the first frame.
        waitUntil("recording to run", timeoutMs = 90_000) {
            viewModel.recordingDurationMs.value > 1_000 || result.get() != null
        }
        onMain { viewModel.cameraController.stopVideoRecording() }
        waitUntil("clip to be saved", timeoutMs = 60_000) { result.get() != null }

        val (uri, error) = result.get()!!
        return uri ?: throw AssertionError("Recording failed", error)
    }

    /**
     * Returns one frame of each clip and deletes the clips. The camera is closed first,
     * because Android gives up on a frame that takes longer than two seconds to decode.
     */
    private fun readFrames(clips: List<Uri>): List<Bitmap> {
        onMain { viewModel.cameraController.unbindCamera() }
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        return clips.mapIndexed { index, uri ->
            val frame = MediaMetadataRetriever().use { reader ->
                reader.setDataSource(context, uri)
                (1..5).firstNotNullOfOrNull { reader.getFrameAtTime(500_000L) }
            }
            context.contentResolver.delete(uri, null, null)
            frame ?: throw AssertionError("No frame could be read from clip $index")
        }.onEachIndexed { index, frame ->
            // Kept for a look by eye: adb shell run-as <package> cat cache/clip-0.png
            File(context.cacheDir, "clip-$index.png").outputStream().use {
                frame.compress(Bitmap.CompressFormat.PNG, 100, it)
            }
        }
    }

    /** Average distance between the strongest and weakest colour channel; 0 is pure grey. */
    private fun colourfulness(frame: Bitmap): Float {
        val small = Bitmap.createScaledBitmap(frame, 64, 64, true)
        val pixels = IntArray(64 * 64).also { small.getPixels(it, 0, 64, 0, 0, 64, 64) }
        return pixels.map { p ->
            val rgb = intArrayOf(Color.red(p), Color.green(p), Color.blue(p))
            rgb.max() - rgb.min()
        }.average().toFloat()
    }

    /** Switches to the first lens that qualifies, or skips the test when there is none. */
    private fun useLens(feature: String, supports: (LensCapability) -> Boolean) {
        val lens = viewModel.capabilities.value.lenses.firstOrNull(supports)
        assumeTrue("No lens on this device supports $feature", lens != null)
        if (lens!!.id == viewModel.activeLens.value?.id) return
        onMain { viewModel.switchLens(lens.id) }
        SystemClock.sleep(3_000)
        waitUntil("camera to bind") { viewModel.isCameraBound.value }
    }

    private fun takePhoto(): PhotoEntity {
        val before = viewModel.photos.value.map { it.id }.toSet()
        onMain { viewModel.triggerCapture() }
        waitUntil("photo to be saved", timeoutMs = 45_000) {
            viewModel.photos.value.any { it.id !in before } && !viewModel.isCapturing.value
        }
        return viewModel.photos.value.first { it.id !in before }
    }

    /** One finger across the middle of the viewfinder, between two fractions of its width. */
    private fun swipe(from: Float, to: Float, steps: Int = 12) {
        val y = viewfinderBounds().exactCenterY()
        val start = SystemClock.uptimeMillis()
        for (step in 0..steps) {
            val action = when (step) {
                0 -> MotionEvent.ACTION_DOWN
                steps -> MotionEvent.ACTION_UP
                else -> MotionEvent.ACTION_MOVE
            }
            val x = width * (from + (to - from) * step / steps)
            val event = MotionEvent.obtain(start, SystemClock.uptimeMillis(), action, x, y, 0)
            event.source = InputDevice.SOURCE_TOUCHSCREEN
            automation.injectInputEvent(event, true)
            event.recycle()
            SystemClock.sleep(16)
        }
    }

    private fun pinch(startGap: Float, endGap: Float, steps: Int = 24) {
        val cx = width / 2f
        val cy = height * 0.4f
        val down = SystemClock.uptimeMillis()
        fun send(action: Int, pointers: Int, gap: Float) {
            val props = Array(pointers) { i ->
                MotionEvent.PointerProperties().apply {
                    id = i
                    toolType = MotionEvent.TOOL_TYPE_FINGER
                }
            }
            val coords = Array(pointers) { i ->
                MotionEvent.PointerCoords().apply {
                    x = cx + (if (i == 0) -gap else gap) / 2f
                    y = cy
                    pressure = 1f
                    size = 1f
                }
            }
            val event = MotionEvent.obtain(
                down, SystemClock.uptimeMillis(), action, pointers, props, coords,
                0, 0, 1f, 1f, 0, 0, InputDevice.SOURCE_TOUCHSCREEN, 0
            )
            automation.injectInputEvent(event, true)
            event.recycle()
        }
        val second = 1 shl MotionEvent.ACTION_POINTER_INDEX_SHIFT
        send(MotionEvent.ACTION_DOWN, 1, startGap)
        send(MotionEvent.ACTION_POINTER_DOWN or second, 2, startGap)
        for (i in 1..steps) {
            send(MotionEvent.ACTION_MOVE, 2, startGap + (endGap - startGap) * i / steps)
            SystemClock.sleep(16)
        }
        send(MotionEvent.ACTION_POINTER_UP or second, 2, endGap)
        send(MotionEvent.ACTION_UP, 1, endGap)
        SystemClock.sleep(500)
    }

    private fun onMain(block: () -> Unit) = scenario.onActivity { block() }

    private fun waitUntil(what: String, timeoutMs: Long = 20_000, condition: () -> Boolean) {
        val deadline = SystemClock.uptimeMillis() + timeoutMs
        while (!condition()) {
            if (SystemClock.uptimeMillis() > deadline) throw AssertionError("Timed out waiting for $what")
            SystemClock.sleep(100)
        }
    }
}
