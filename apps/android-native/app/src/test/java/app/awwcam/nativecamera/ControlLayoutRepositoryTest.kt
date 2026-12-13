package app.awwcam.nativecamera

import app.awwcam.nativecamera.procontrols.ControlLayoutRepository
import app.awwcam.nativecamera.procontrols.ControlPresetId
import app.awwcam.nativecamera.procontrols.InMemoryControlLayoutStore
import app.awwcam.nativecamera.procontrols.ProControlId
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ControlLayoutRepositoryTest {

    @Test
    fun `presets toggling reordering pinning custom save and restore defaults work per device`() = runTest {
        val repo = ControlLayoutRepository(InMemoryControlLayoutStore())
        val deviceA = "Pixel_9_Pro"
        val deviceB = "Galaxy_A54"

        // Default is Professional with all controls
        val initial = repo.getLayout(deviceA)
        assertEquals(ControlPresetId.PROFESSIONAL, initial.presetId)
        assertEquals(ProControlId.allOrdered.size, initial.enabledControls.size)

        // Switch Device A to Beginner preset
        val beginner = repo.selectPreset(deviceA, ControlPresetId.BEGINNER)
        assertEquals(ControlPresetId.BEGINNER, beginner.presetId)
        assertTrue(beginner.hideAdvancedControls)
        assertFalse(beginner.enabledControls.contains(ProControlId.ISO))

        // Device B stays unaffected
        assertEquals(ControlPresetId.PROFESSIONAL, repo.getLayout(deviceB).presetId)

        // Toggle ISO on, pin to quick access, reorder upward
        repo.toggleControl(deviceA, ProControlId.ISO, true)
        repo.togglePinQuickAccess(deviceA, ProControlId.ISO)
        val beforeIdx = repo.getLayout(deviceA).orderedControls.indexOf(ProControlId.SHUTTER_SPEED)
        val moved = repo.moveControl(deviceA, ProControlId.SHUTTER_SPEED, -1)
        assertEquals((beforeIdx - 1).coerceAtLeast(0), moved.orderedControls.indexOf(ProControlId.SHUTTER_SPEED))
        assertTrue(moved.quickAccessControls.contains(ProControlId.ISO))

        // Save as custom preset, reset to Night, then reapply custom preset
        repo.saveCustomPreset(deviceA, "Street Night Hybrid")
        repo.selectPreset(deviceA, ControlPresetId.NIGHT)
        assertEquals(ControlPresetId.NIGHT, repo.getLayout(deviceA).presetId)

        val reapplied = repo.applyCustomPreset(deviceA, "Street Night Hybrid")
        assertEquals("Street Night Hybrid", reapplied?.presetName)
        assertTrue(reapplied?.quickAccessControls?.contains(ProControlId.ISO) == true)

        // Restore default
        val restored = repo.restoreDefault(deviceA)
        assertEquals(ControlPresetId.PROFESSIONAL, restored.presetId)
        assertFalse(restored.hideAdvancedControls)
    }
}
