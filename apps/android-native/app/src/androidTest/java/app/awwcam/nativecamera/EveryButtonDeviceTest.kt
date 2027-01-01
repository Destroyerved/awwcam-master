package app.awwcam.nativecamera

import android.accessibilityservice.AccessibilityService
import android.os.SystemClock
import android.util.Log
import androidx.test.ext.junit.runners.AndroidJUnit4
import app.awwcam.nativecamera.camera.capabilities.CameraDeviceCapabilities
import app.awwcam.nativecamera.camera.capabilities.LensCapability
import app.awwcam.nativecamera.camera.capabilities.LensFacing
import app.awwcam.nativecamera.camera.controller.ActiveCameraParameters
import app.awwcam.nativecamera.camera.controller.CaptureMode
import app.awwcam.nativecamera.camera.controller.FlashSetting
import app.awwcam.nativecamera.imaging.CameraFormats
import app.awwcam.nativecamera.imaging.EditRecipeSerializer
import app.awwcam.nativecamera.imaging.PrintFrame
import app.awwcam.nativecamera.procontrols.ControlAvailability
import app.awwcam.nativecamera.procontrols.ControlCategory
import app.awwcam.nativecamera.procontrols.ControlPresetId
import app.awwcam.nativecamera.procontrols.ProControlId
import app.awwcam.nativecamera.ui.camera.CAPTURE_DECK
import app.awwcam.nativecamera.ui.components.displayName
import kotlinx.coroutines.flow.MutableStateFlow
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/** Presses every button of the app, one after the other, and looks whether anything happens. */
@RunWith(AndroidJUnit4::class)
class EveryButtonDeviceTest : CameraDeviceTest() {

    @Before
    fun startFresh() {
        onMain {
            viewModel.selectControlPreset(ControlPresetId.PROFESSIONAL)
            viewModel.selectFilmProfile(viewModel.looks.value.first { it.id == "ccd-03" })
            viewModel.updateCameraParameters {
                ActiveCameraParameters(selectedLensId = backLens(), filmProfileId = "ccd-03")
            }
        }
        settle()
    }

    // ── One test for everything that was broken ─────────────────────────────

    @Test
    fun imaxIsTwoTapsAwayAndChangesThePictureAtOnce() {
        press("Photo shape: 4:3")
        press("IMAX 1.43")
        waitUntil("the wide picture") { viewfinderBounds().let { it.width() > 1.4f * it.height() } }
        waitUntil("the whole name on the button") { find("Photo shape: IMAX 1.43") != null }

        val photo = takePhoto()
        assertEquals("${photo.width}x${photo.height}", 1.43f, photo.width.toFloat() / photo.height, 0.02f)

        press("Photo shape: IMAX 1.43")
        press("4:3")
        waitUntil("the tall picture again") { viewfinderBounds().let { it.height() > 1.3f * it.width() } }
    }

    @Test
    fun everyShapeInTheListIsAppliedWithOneTap() {
        for (shape in CameraFormats.presets) {
            press("Photo shape: ${CameraFormats.chipLabel(viewModel.cameraParams.value.activeAspectRatio)}")
            press("More")
            press("${CameraFormats.chipLabel(shape.id)}, ${shape.name}")
            waitUntil(shape.id) { viewModel.cameraParams.value.aspectRatio == shape.id }
            val expected = if (shape.numericRatio == null) 0.75f else shapeOf(shape.id)
            waitUntil("${shape.id} in the viewfinder") {
                viewfinderBounds().let { kotlin.math.abs(it.width().toFloat() / it.height() - expected) < 0.03f * expected }
            }
        }
    }

    @Test
    fun theShutterButtonCancelsTheCountdown() {
        val before = viewModel.photos.value.size
        press("Timer: off")
        press("Timer: 3 seconds")
        press("Take photo")
        waitUntil("the countdown") { viewModel.countdownRemainingSec.value > 0 }
        press("Cancel the countdown")
        waitUntil("the end of the countdown", 1_500) { viewModel.countdownRemainingSec.value == 0 }
        SystemClock.sleep(1_500)
        assertFalse(viewModel.isCapturing.value)
        assertEquals("A photo was taken anyway", before, viewModel.photos.value.size)
    }

    @Test
    fun theTimerAlsoWorksForVideosAndTheButtonAnswersAtOnce() {
        onMain { viewModel.updateCameraParameters { it.copy(captureMode = CaptureMode.VIDEO, timerSeconds = 3) } }
        settle()
        press("Record video")
        waitUntil("the countdown") { viewModel.countdownRemainingSec.value > 0 }
        assertFalse(viewModel.isRecordingVideo.value)
        waitUntil("the recording") { viewModel.isRecordingVideo.value }
        assertTrue("The button should not wait for the first frame", viewModel.recordingDurationMs.value < 1_000)
        waitUntil("a clip", 90_000) { viewModel.recordingDurationMs.value > 800 }
        press("Stop recording")
        waitUntil("the clip to be saved", 60_000) { !viewModel.isRecordingVideo.value }
    }

    @Test
    fun holdingTheShutterSavesFourPhotos() {
        val before = viewModel.photos.value.map { it.id }.toSet()
        find("Take photo")!!.hold()
        waitUntil("four photos", 120_000) { viewModel.photos.value.count { it.id !in before } == 4 }
    }

    @Test
    fun whatOnlyWorksForPhotosIsSwitchedOffForVideos() {
        onMain { viewModel.updateCameraParameters { it.copy(captureMode = CaptureMode.VIDEO) } }
        settle()
        press("Camera options")
        waitUntil("the options", 60_000) { nodes().any { it.label.startsWith("HDR") } }
        for (name in listOf("HDR", "Low light", "Date stamp")) {
            val tile = nodes().first { it.label.startsWith(name) }
            assertTrue("$name: ${tile.label}", tile.label.contains("Photos only") && !tile.isEnabled)
        }
    }

    @Test
    fun selfiesHaveAFlash() {
        val front = viewModel.capabilities.value.primaryLensForFacing(LensFacing.FRONT) ?: return
        onMain { viewModel.switchLens(front.id) }
        settle()
        // An emulator says that its front camera has a lamp. Phones have none there.
        pretendLens(front.id) { it.copy(supportsFlash = false) }
        press("Flash: off")
        press("Flash: auto")
        waitUntil("flash on") { viewModel.cameraParams.value.flashSetting == FlashSetting.ON }
        val before = viewModel.photos.value.size
        press("Take photo")
        waitUntil("the light") { viewModel.screenFlash.value }
        waitUntil("a photo", 45_000) { viewModel.photos.value.size > before }
        assertFalse("The screen stays bright", viewModel.screenFlash.value)
    }

    @Test
    fun aCameraBringsItsShapeAndItsPrint() {
        press("Pick a camera")
        press("Sunset Instant 1977 · Instant camera, square prints")
        waitUntil("the square picture") { viewfinderBounds().let { kotlin.math.abs(it.width() - it.height()) < 4 } }
        photograph("print")

        val photo = takePhoto()
        assertEquals("cam-sunset", photo.filmProfileId)
        assertEquals(PrintFrame.INSTANT.id, EditRecipeSerializer.decode(photo.editRecipeJson).frameStyle)
        val paper = PrintFrame.INSTANT.margins
        assertEquals(
            "${photo.width}x${photo.height}",
            (1 + paper.left + paper.right) / (1 + paper.top + paper.bottom),
            photo.width.toFloat() / photo.height,
            0.01f
        )

        press("Pick a camera")
        press("Put away")
        waitUntil("the shape from before") { viewModel.cameraParams.value.aspectRatio == "4:3" }
        assertNull(viewModel.cameraParams.value.shapeBeforeCamera)
    }

    @Test
    fun theFiltersStayInPlaceWhenFewCamerasAreLeft() {
        press("Pick a camera")
        waitUntil("the cameras") { find("Instant") != null }
        settle()
        val before = find("Instant")!!.bounds
        press("Instant")
        waitUntil("only instant cameras") { find("Instant")?.isOn == true }
        settle()
        assertEquals(before, find("Instant")!!.bounds)
    }

    @Test
    fun swipingWalksThroughTheCameras() {
        val cameras = viewModel.cameras.value
        onMain { viewModel.selectFilmProfile(cameras[0]) }
        settle()
        swipe(from = 0.8f, to = 0.2f)
        waitUntil("the next camera") { viewModel.cameraParams.value.filmProfileId == cameras[1].id }
        swipe(from = 0.2f, to = 0.8f)
        waitUntil("the first camera again") { viewModel.cameraParams.value.filmProfileId == cameras[0].id }
        waitUntil("its name on the strip") { nodes().any { it.label == "${cameras[0].displayName}, change strength" } }
    }

    @Test
    fun everyToolOfTheEditorEndsUpInThePhoto() {
        val photo = takePhoto()
        openLastPhoto()
        press("Edit")
        waitUntil("the editor", 60_000) { find("Texture") != null }
        fun turnOn(name: String) {
            press(name)
            waitUntil("$name to be on") { find(name)?.isOn == true }
        }
        fun moveEverySlider() {
            val count = nodes().count { it.range != null }
            assertTrue("No sliders", count > 0)
            repeat(count) { index ->
                fun slider() = nodes().filter { it.range != null }[index]
                val before = slider().range!!.current
                val (start, end) = slider().range!!.range.let { it.start to it.endInclusive }
                slider().set(start + (end - start) * 0.7f)
                waitUntil("slider $index to move") { slider().range!!.current != before }
            }
        }

        turnOn("Direct Flash")
        turnOn("Date stamp")
        turnOn("Cameras")
        turnOn("Sunset Instant")
        assertTrue("A print comes with its border", find("White border")!!.isOn)
        press("White border")
        waitUntil("no border") { find("White border")?.isOn == false }
        turnOn("White border")
        moveEverySlider()
        turnOn("Light")
        moveEverySlider()
        turnOn("Texture")
        moveEverySlider()
        photograph("edited")
        press("Save")
        fun saved() = viewModel.photos.value.first { it.id == photo.id }
        waitUntil("the photo to be saved", 60_000) { saved().updatedAt > photo.updatedAt }

        val recipe = EditRecipeSerializer.decode(saved().editRecipeJson)
        assertEquals("cam-sunset", recipe.filmProfileId)
        assertEquals(PrintFrame.INSTANT.id, recipe.frameStyle)
        assertEquals(true, recipe.dateStamp?.enabled)
        assertEquals(0.05f + 0.95f * 0.7f, recipe.filmStrength, 0.02f)
        assertEquals(0.8f, recipe.adjustments.exposure, 0.05f)
        assertEquals(140f, recipe.adjustments.grain, 3f)
    }

    // ── Every button there is ───────────────────────────────────────────────

    @Test
    fun everyToolChangesSomething() {
        val dead = mutableListOf<String>()
        for (category in ControlCategory.entries) {
            for (tool in viewModel.resolvedControls.value.filter { it.id.category == category }) {
                if (tool.availability is ControlAvailability.Unavailable) continue
                openOptions()
                press(category.title)
                // Not the switch further up, which has the whole name on it
                press("${tool.id}") { it.label.startsWith("${tool.id.shortLabel} ") && it.label != tool.id.label }
                waitUntil("the panel of ${tool.id}") { find("Done") != null }
                if (!useSomethingBelow(tool.id.label)) dead += tool.id.name
                Log.i(TAG, "${tool.id}: ${if (tool.id.name in dead) "DEAD" else "works"}")
                onMain {
                    viewModel.updateCameraParameters {
                        ActiveCameraParameters(selectedLensId = backLens(), filmProfileId = "ccd-03")
                    }
                }
            }
        }
        assertTrue("These tools do nothing: $dead", dead.isEmpty())
    }

    @Test
    fun everyButtonOfTheCameraScreen() = sweep("camera", isOpen = ::isCameraOpen) { backToCamera() }

    @Test
    fun everyButtonInProMode() {
        sweep("pro", isOpen = { isCameraOpen() && viewModel.cameraParams.value.captureMode == CaptureMode.PRO }) {
            backToCamera()
            onMain { viewModel.updateCameraParameters { it.copy(captureMode = CaptureMode.PRO) } }
        }
    }

    @Test
    fun everyButtonOfTheOptions() = sweep("options", isOpen = { find("Set it by hand") != null }) { openOptions() }

    @Test
    fun everyButtonOfTheLooks() = sweep("looks", isOpen = ::isSheetOpen) {
        backToCamera()
        press("Browse all looks")
    }

    @Test
    fun everyButtonOfTheCameras() = sweep("cameras", isOpen = ::isSheetOpen) {
        backToCamera()
        press("Pick a camera")
    }

    @Test
    fun everyButtonOfThePhotos() {
        takePhoto()
        sweep("photos", isOpen = { find("Your photos") != null && find("Search") != null }) { openPhotos() }
    }

    @Test
    fun everyButtonOfAPhoto() {
        takePhoto()
        sweep("photo", isOpen = { find("All photos") != null }) { openLastPhoto() }
    }

    @Test
    fun everyButtonOfTheEditor() {
        takePhoto()
        sweep("editor", isOpen = { find("Texture") != null }) {
            openLastPhoto()
            press("Edit")
        }
    }

    @Test
    fun everyButtonOfTheSettings() {
        // The website opens the browser, which is not part of the app.
        sweep("settings", skip = { it.startsWith("Website") }, isOpen = { find("Settings") != null && find("Back") != null }) {
            openOptions()
            press("Settings")
        }
    }

    @Test
    fun everyButtonOfTheToolList() {
        sweep("tools", isOpen = { find("Camera tools") != null && find("Save this set of tools") != null }) {
            openOptions()
            press("Choose tools")
        }
    }

    // ── How it's done ───────────────────────────────────────────────────────

    /** Presses everything that is not on already, scrolls on, and lists what had no effect. */
    private fun sweep(place: String, skip: (String) -> Boolean = { false }, isOpen: () -> Boolean, open: () -> Unit) {
        val pressed = linkedSetOf<String>()
        val dead = mutableListOf<String>()
        val off = sortedSetOf<String>()
        fun openIt() {
            open()
            waitUntil("$place to open", 60_000) { isOpen() }
            settle()
            // The screen before it stays there until it has faded out.
            SystemClock.sleep(600)
        }
        // The dark part around a sheet, which a tall sheet covers up.
        fun isLeftOut(label: String) = label == "Close sheet" || skip(label)
        // The same button can say a new number after every photo.
        fun keyOf(node: Node) = node.label.replace(Regex("\\d+ saved"), "n saved")
        fun next(): Node? {
            repeat(80) {
                val all = nodes()
                off += all.filter { it.isButton && !it.isEnabled }.map { it.label }
                val list = all.lastOrNull { it.scrollsAcross } ?: all.lastOrNull { it.scrollsDown }
                all.firstOrNull {
                    it.isButton && it.isEnabled && !it.isOn && keyOf(it) !in pressed && !isLeftOut(it.label) &&
                        (it.isWhole || list == null)
                }?.let { return it }
                list?.scroll() ?: return null
            }
            return null
        }
        openIt()
        photograph(place)
        val end = SystemClock.uptimeMillis() + SWEEP_LIMIT_MS
        while (true) {
            val button = resting(next() ?: break)
            if (SystemClock.uptimeMillis() > end) {
                Log.w(TAG, "$place: out of time before ${button.label}")
                break
            }
            pressed += keyOf(button)
            val before = state()
            button.press()
            val deadline = SystemClock.uptimeMillis() + ANSWER_LIMIT_MS
            var answered = false
            while (!answered && SystemClock.uptimeMillis() < deadline) {
                SystemClock.sleep(80)
                answered = state() != before
            }
            Log.i(TAG, "$place: ${button.label} ${if (answered) "works" else "DEAD"}")
            if (!answered) dead += button.label
            settle()
            returnToApp()
            if (!isOpen()) {
                if (button.label.endsWith(" faves")) dead += "${button.label} (closes the sheet)"
                openIt()
            }
        }
        Log.i(TAG, "$place: switched off ${off - pressed}")
        Log.i(TAG, "$place: ${pressed.size} buttons, ${dead.size} dead $dead")
        assertTrue("Only ${pressed.size} buttons in $place", pressed.size >= 5)
        assertTrue("Nothing happens in $place after pressing $dead", dead.isEmpty())
    }

    /** Uses the first choice or slider of the panel with this title. */
    private fun useSomethingBelow(title: String): Boolean {
        repeat(8) { nodes().lastOrNull { it.scrollsDown }?.scroll() }
        settle()
        val all = nodes()
        val done = all.first { it.label == "Done" }.bounds
        val inPanel = all.filter { it.bounds.top >= done.bottom - 8 }
        val before = state()
        val slider = inPanel.firstOrNull { it.range != null && it.isEnabled }
        if (slider != null) {
            val (start, end) = slider.range!!.range.let { it.start to it.endInclusive }
            slider.set(start + (end - start) * if (slider.range.current > (start + end) / 2) 0.2f else 0.8f)
        } else {
            // A tool with nothing but a switch may be on already.
            val choices = inPanel.filter { it.isButton && it.isEnabled }
            val choice = choices.firstOrNull { !it.isOn } ?: choices.singleOrNull()
                ?: return false.also { Log.w(TAG, "$title is empty") }
            choice.press()
        }
        val deadline = SystemClock.uptimeMillis() + ANSWER_LIMIT_MS
        while (SystemClock.uptimeMillis() < deadline) {
            if (state() != before) return true
            SystemClock.sleep(80)
        }
        return false
    }

    /** Everything a button can change: settings, photos, and what is on the screen. */
    private fun state(): String = listOf(
        viewModel.cameraParams.value,
        viewModel.favoriteFilmIds.value,
        viewModel.controlLayout.value,
        viewModel.userPrefs.value,
        viewModel.photos.value.map { it.id to it.updatedAt },
        viewModel.isCapturing.value,
        viewModel.isRecordingVideo.value,
        viewModel.statusBanner.value,
        nodes().filterNot { it.label.contains("too bright") }.joinToString("\n") {
            "${it.label}|${it.isOn}|${it.isEnabled}|${it.bounds}|${it.range?.current}|${it.says}"
        }
    ).joinToString("\n")

    /** Changes what the app knows about a lens. */
    private fun pretendLens(id: String, change: (LensCapability) -> LensCapability) {
        val field = viewModel.javaClass.getDeclaredField("_capabilities").apply { isAccessible = true }
        @Suppress("UNCHECKED_CAST")
        val known = field.get(viewModel) as MutableStateFlow<CameraDeviceCapabilities>
        onMain { known.value = known.value.copy(lenses = known.value.lenses.map { if (it.id == id) change(it) else it }) }
        settle()
    }

    /** Waits until nothing moves on its own any more. */
    private fun settle() {
        SystemClock.sleep(150)
        waitUntil("the app to be quiet", 60_000) {
            !viewModel.isCapturing.value && viewModel.countdownRemainingSec.value == 0 &&
                viewModel.statusBanner.value == null
        }
        rest()
    }

    /** Waits for the end of every animation. */
    private fun rest() {
        var last = state()
        val deadline = SystemClock.uptimeMillis() + 5_000
        while (SystemClock.uptimeMillis() < deadline) {
            SystemClock.sleep(180)
            val now = state()
            if (now == last) return
            last = now
        }
    }

    /** Closes what Android shows on top, such as the apps to share with. */
    private fun returnToApp() {
        repeat(3) {
            val end = SystemClock.uptimeMillis() + 3_000
            while (SystemClock.uptimeMillis() < end) {
                if (nodes().isNotEmpty()) return
                SystemClock.sleep(150)
            }
            photograph("on top of the app")
            automation.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK)
        }
        waitUntil("the app to be in front") { nodes().isNotEmpty() }
    }

    /** Its title may be scrolled away. */
    private fun isSheetOpen() = nodes().let { all -> all.isNotEmpty() && all.none { it.label == CAPTURE_DECK } }

    private fun isCameraOpen() = nodes().any { it.label == CAPTURE_DECK }

    private fun backToCamera() {
        if (viewModel.isRecordingVideo.value) {
            onMain { viewModel.cameraController.stopVideoRecording() }
            waitUntil("the clip to end", 60_000) { !viewModel.isRecordingVideo.value }
        }
        repeat(6) {
            returnToApp()
            if (isCameraOpen()) return@repeat
            // The editor asks before it forgets changes.
            val leave = find("Throw away")
            val before = state()
            if (leave != null) leave.press() else automation.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK)
            // Going back once too often would leave the app.
            val end = SystemClock.uptimeMillis() + 5_000
            while (SystemClock.uptimeMillis() < end && (state() == before || nodes().isEmpty())) {
                SystemClock.sleep(150)
            }
            rest()
        }
        waitUntil("the camera screen") { isCameraOpen() }
        waitUntil("the camera") { viewModel.isCameraBound.value }
        settle()
    }

    private fun openOptions() {
        backToCamera()
        press("Camera options")
        waitUntil("the options", 60_000) { find("Set it by hand") != null }
        settle()
    }

    private fun openLastPhoto() {
        backToCamera()
        press("with the last photo") { it.label.startsWith("Your photos") }
        waitUntil("the photo") { find("All photos") != null }
        settle()
    }

    private fun openPhotos() {
        openLastPhoto()
        press("All photos")
    }

    private fun backLens() = viewModel.capabilities.value.primaryLensForFacing(LensFacing.BACK)?.id

    private companion object {
        const val TAG = "EveryButton"
        const val ANSWER_LIMIT_MS = 3_000L
        const val SWEEP_LIMIT_MS = 600_000L
    }
}
