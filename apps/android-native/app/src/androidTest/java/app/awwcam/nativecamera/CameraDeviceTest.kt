package app.awwcam.nativecamera

import android.Manifest
import android.app.UiAutomation
import android.graphics.Bitmap
import android.graphics.Rect
import android.os.SystemClock
import android.view.InputDevice
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.inspector.WindowInspector
import androidx.compose.ui.platform.ViewRootForTest
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getAllSemanticsNodes
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.state.ToggleableState
import androidx.lifecycle.ViewModelProvider
import androidx.test.core.app.ActivityScenario
import androidx.test.platform.app.InstrumentationRegistry
import app.awwcam.nativecamera.camera.capabilities.LensCapability
import app.awwcam.nativecamera.camera.controller.CaptureFormat
import app.awwcam.nativecamera.camera.controller.CaptureMode
import app.awwcam.nativecamera.data.db.PhotoEntity
import app.awwcam.nativecamera.imaging.CameraFormats
import app.awwcam.nativecamera.imaging.gl.LiveFilmPreviewView
import app.awwcam.nativecamera.ui.MainActivity
import app.awwcam.nativecamera.ui.MainViewModel
import org.junit.After
import org.junit.Assume.assumeTrue
import org.junit.Before
import java.io.File
import kotlin.math.abs

/** Opens the real camera screen on a device or emulator, and knows how to use it. */
abstract class CameraDeviceTest {

    protected val automation: UiAutomation =
        InstrumentationRegistry.getInstrumentation().uiAutomation
    protected lateinit var scenario: ActivityScenario<MainActivity>
    protected lateinit var viewModel: MainViewModel
    protected var width = 0
    protected var height = 0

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

    /** Width / height a format has while the phone is held upright. */
    protected fun shapeOf(ratio: String) = CameraFormats.sceneCropRatio(ratio, sceneIsPortrait = true)!!

    protected fun viewfinderBounds(): Rect {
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

    /** Something on the screen, as it was at one moment. Read from inside the app, which takes milliseconds. */
    protected class Node(semantics: SemanticsNode, window: IntArray, private val touch: (Rect, Long) -> Unit) {
        private val config = semantics.config
        val label = config.getOrNull(SemanticsProperties.ContentDescription)?.joinToString()
            ?: config.getOrNull(SemanticsProperties.Text)?.joinToString(" ") { it.text } ?: ""
        val bounds = semantics.boundsInWindow.let {
            Rect(it.left.toInt(), it.top.toInt(), it.right.toInt(), it.bottom.toInt()).apply { offset(window[0], window[1]) }
        }
        /** False when part of it is scrolled away. */
        val isWhole = bounds.width() * bounds.height() > 0.9f * semantics.size.width * semantics.size.height
        val isEnabled = SemanticsProperties.Disabled !in config
        val isOn = config.getOrNull(SemanticsProperties.Selected) == true ||
            config.getOrNull(SemanticsProperties.ToggleableState) == ToggleableState.On
        private val isEditable = SemanticsProperties.EditableText in config
        val isButton = SemanticsActions.OnClick in config && !isEditable && label.isNotBlank()
        val range = config.getOrNull(SemanticsProperties.ProgressBarRangeInfo)
            .takeIf { SemanticsActions.SetProgress in config }
        val says = config.getOrNull(SemanticsProperties.StateDescription)
        private val across = config.getOrNull(SemanticsProperties.HorizontalScrollAxisRange)
        private val down = config.getOrNull(SemanticsProperties.VerticalScrollAxisRange)
        val scrollsAcross = across != null && across.value() < across.maxValue()
        val scrollsDown = down != null && down.value() < down.maxValue()

        /** With a finger, so that it doesn't work when something lies on top. */
        fun press() = touch(bounds, 50)
        fun hold() = touch(bounds, 1_800)

        fun set(value: Float) = act { config[SemanticsActions.SetProgress].action!!(value) }
        fun scroll() = act {
            val scrollBy = config[SemanticsActions.ScrollBy].action!!
            if (scrollsAcross) scrollBy(bounds.width() * 0.7f, 0f) else scrollBy(0f, bounds.height() * 0.6f)
        }

        private fun act(block: () -> Unit) {
            InstrumentationRegistry.getInstrumentation().runOnMainSync(block)
            SystemClock.sleep(300)
        }
    }

    /** Everything in the window in front. Nothing, when another app is in front. */
    protected fun nodes(): List<Node> {
        val found = mutableListOf<Node>()
        InstrumentationRegistry.getInstrumentation().runOnMainSync {
            fun rootOf(view: View): ViewRootForTest? = when (view) {
                is ViewRootForTest -> view
                is ViewGroup -> (0 until view.childCount).firstNotNullOfOrNull { rootOf(view.getChildAt(it)) }
                else -> null
            }
            val front = WindowInspector.getGlobalWindowViews().lastOrNull { it.hasWindowFocus() }
            val root = front?.let(::rootOf) ?: return@runOnMainSync
            val at = IntArray(2).also(root.view::getLocationOnScreen)
            val inWindow = IntArray(2).also(root.view::getLocationInWindow)
            val window = intArrayOf(at[0] - inWindow[0], at[1] - inWindow[1])
            root.semanticsOwner.getAllSemanticsNodes(mergingEnabled = true)
                .mapTo(found) { Node(it, window, ::touch) }
            found.removeAll { it.bounds.isEmpty }
        }
        return found
    }

    private fun touch(at: Rect, millis: Long) {
        val start = SystemClock.uptimeMillis()
        fun send(action: Int) {
            val event = MotionEvent.obtain(start, SystemClock.uptimeMillis(), action, at.exactCenterX(), at.exactCenterY(), 0)
            event.source = InputDevice.SOURCE_TOUCHSCREEN
            automation.injectInputEvent(event, true)
            event.recycle()
        }
        send(MotionEvent.ACTION_DOWN)
        SystemClock.sleep(millis)
        send(MotionEvent.ACTION_UP)
    }

    protected fun find(label: String): Node? = nodes().firstOrNull { it.label == label }

    /** The same button once it has stopped moving, such as in a list that still scrolls. */
    protected fun resting(node: Node): Node {
        var last = node
        repeat(30) {
            SystemClock.sleep(100)
            val now = nodes().filter { it.isButton && it.label == last.label }
                .minByOrNull { abs(it.bounds.top - last.bounds.top) + abs(it.bounds.left - last.bounds.left) } ?: return last
            if (now.bounds == last.bounds) return now
            last = now
        }
        return last
    }

    protected fun topOf(description: String): Int {
        var top = 0
        waitUntil("\"$description\" on screen") { find(description)?.also { top = it.bounds.top } != null }
        return top
    }

    /** Presses the button with this label, and scrolls to it if it is further down. */
    protected fun press(label: String) = press("\"$label\"") { it.label == label }

    protected fun press(what: String, matches: (Node) -> Boolean) {
        waitUntil("the button $what") {
            val all = nodes()
            val button = all.firstOrNull { it.isButton && it.isEnabled && matches(it) }
            if (button?.isWhole != true) {
                all.lastOrNull { it.scrollsDown }?.scroll() ?: all.lastOrNull { it.scrollsAcross }?.scroll()
            }
            // At the end of a list, a part of it has to do.
            nodes().firstOrNull { it.isButton && it.isEnabled && matches(it) }
                ?.takeIf { it.isWhole || all.none { list -> list.scrollsDown || list.scrollsAcross } }
                ?.let(::resting)?.press() != null
        }
    }

    /** Switches to the first lens that qualifies, or skips the test when there is none. */
    protected fun useLens(feature: String, supports: (LensCapability) -> Boolean) {
        val lens = viewModel.capabilities.value.lenses.firstOrNull(supports)
        assumeTrue("No lens on this device supports $feature", lens != null)
        if (lens!!.id == viewModel.activeLens.value?.id) return
        onMain { viewModel.switchLens(lens.id) }
        SystemClock.sleep(3_000)
        waitUntil("camera to bind") { viewModel.isCameraBound.value }
    }

    protected fun takePhoto(): PhotoEntity {
        val before = viewModel.photos.value.map { it.id }.toSet()
        onMain { viewModel.triggerCapture() }
        waitUntil("photo to be saved", timeoutMs = 45_000) {
            viewModel.photos.value.any { it.id !in before } && !viewModel.isCapturing.value
        }
        return viewModel.photos.value.first { it.id !in before }
    }

    /** One finger across the middle of the viewfinder, between two fractions of its width. */
    protected fun swipe(from: Float, to: Float, steps: Int = 12) {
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

    /** Keeps what the screen shows, in Android/data/<app>/files/screens. */
    protected fun photograph(name: String) {
        val folder = InstrumentationRegistry.getInstrumentation().targetContext.getExternalFilesDir("screens")
        val screen = automation.takeScreenshot() ?: return
        File(folder, "$name.png").outputStream().use { screen.compress(Bitmap.CompressFormat.PNG, 100, it) }
        screen.recycle()
    }

    protected fun onMain(block: () -> Unit) = scenario.onActivity { block() }

    protected fun waitUntil(what: String, timeoutMs: Long = 20_000, condition: () -> Boolean) {
        val deadline = SystemClock.uptimeMillis() + timeoutMs
        while (!condition()) {
            if (SystemClock.uptimeMillis() > deadline) {
                photograph("timeout ${what.filter { it.isLetterOrDigit() || it == ' ' }}")
                throw AssertionError("Timed out waiting for $what")
            }
            SystemClock.sleep(100)
        }
    }
}
