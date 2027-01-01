package app.awwcam.nativecamera

import app.awwcam.nativecamera.camera.controller.ActiveCameraParameters
import app.awwcam.nativecamera.camera.controller.CaptureMode
import app.awwcam.nativecamera.imaging.CameraFormats
import app.awwcam.nativecamera.imaging.FilmProfile
import app.awwcam.nativecamera.imaging.FilmProfileParser
import app.awwcam.nativecamera.imaging.PrintFrame
import app.awwcam.nativecamera.ui.components.cameraGroupLabel
import app.awwcam.nativecamera.ui.components.displayName
import app.awwcam.nativecamera.ui.components.note
import app.awwcam.nativecamera.ui.components.pictureId
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class CameraCatalogTest {

    private val catalog = FilmProfileParser.parseCameras(find("src/main/assets/cameras.json").readText())
    private val bundledLooks = FilmProfileParser.parseCatalog(find("src/main/assets/film_profiles.json").readText()).profiles

    @Test
    fun `there is a camera of every kind`() {
        val groups = catalog.cameras.groupBy { it.camera!!.group }
        assertEquals(setOf("digicam", "dslr", "instant", "film", "vintage", "video"), groups.keys)
        groups.forEach { (group, cameras) ->
            assertTrue("$group has only ${cameras.size}", cameras.size >= 3)
            assertTrue(cameraGroupLabel(group).first().isUpperCase())
        }
        assertEquals(30, catalog.cameras.size)
        assertEquals(8, catalog.looks.size)
    }

    @Test
    fun `no id is used twice and only cameras are cameras`() {
        val all = bundledLooks + catalog.looks + catalog.cameras
        assertEquals(all.size, all.map { it.id }.toSet().size)
        (bundledLooks + catalog.looks).forEach { assertNull("${it.id} is not a camera", it.camera) }
    }

    @Test
    fun `every camera has a body, a photo it took, a real shape and a known paper`() {
        val pictures = find("../../../packages/film-profiles/pictures")
        catalog.cameras.forEach { camera ->
            val info = camera.camera!!
            assertTrue("no body for ${camera.id}", File(pictures, "cameras/${camera.pictureId}.webp").isFile)
            assertTrue("no photo by ${camera.id}", File(pictures, "shots/${camera.pictureId}.webp").isFile)
            assertNotNull("${camera.id} has the unknown shape ${camera.format}", CameraFormats.preset(camera.format))
            assertTrue("${camera.id}: ${info.frame}", info.frame == PrintFrame.NONE || PrintFrame.of(info.frame) != null)
            assertTrue("${camera.id}: ${info.year}", info.year in 1900..2015)
            assertEquals(3, camera.digital.monoTint.size)
        }
        catalog.looks.forEach {
            assertTrue("no picture for ${it.id}", File(pictures, "looks/${it.pictureId}.webp").isFile)
        }
    }

    @Test
    fun `names of cameras are easy to read`() {
        val names = catalog.cameras.associate { it.id to it.displayName }
        assertEquals("Steel Shot", names["cam-steel-shot"])
        assertEquals("Campus DSLR", names["cam-campus"])
        assertEquals("Handy DV", names["cam-handy"])
        assertTrue(camera("cam-steel-shot").note.startsWith("2004 · "))
    }

    @Test
    fun `a camera brings its shape and gives the old one back`() {
        val look = bundledLooks.first { it.format == "4:3" }
        val start = ActiveCameraParameters(filmProfileId = look.id).withAspectRatio("16:9")

        val instant = start.withFilm(look, camera("cam-sunset"))
        assertEquals("1:1", instant.aspectRatio)
        val film = instant.withFilm(camera("cam-sunset"), camera("cam-party"))
        assertEquals("3:2", film.aspectRatio)

        val back = film.withFilm(camera("cam-party"), look)
        assertEquals("16:9", back.aspectRatio)
        assertNull(back.shapeBeforeCamera)
    }

    @Test
    fun `a shape picked for a camera does not stay for the looks`() {
        val look = bundledLooks.first { it.format == "4:3" }
        val other = bundledLooks.first { it.format == "3:2" }
        val wide = ActiveCameraParameters(filmProfileId = look.id)
            .withFilm(look, camera("cam-steel-shot"))
            .withAspectRatio("1.43:1")
        assertEquals("1.43:1", wide.aspectRatio)
        assertFalse(wide.aspectRatioChosen)
        // Nobody picked a shape for the looks, so the next one suggests its own.
        assertEquals("3:2", wide.withFilm(camera("cam-steel-shot"), other).aspectRatio)
    }

    @Test
    fun `only video cameras change the shape of clips`() {
        val look = bundledLooks.first()
        val start = ActiveCameraParameters(filmProfileId = look.id, captureMode = CaptureMode.VIDEO).withAspectRatio("1:1")
        assertEquals("1:1", start.withFilm(look, camera("cam-sunset")).videoAspectRatio)
        val tape = start.withFilm(look, camera("cam-tape"))
        assertEquals("4:3", tape.videoAspectRatio)
        assertEquals("1:1", tape.withFilm(camera("cam-tape"), camera("cam-sunset")).videoAspectRatio)
        assertEquals("1:1", tape.withoutCamera().videoAspectRatio)
    }

    @Test
    fun `a camera starts at full strength`() {
        val look = bundledLooks.first()
        val faint = ActiveCameraParameters(filmProfileId = look.id, filmStrength = 0.3f)
        val box = faint.withFilm(look, camera("cam-box"))
        assertEquals(camera("cam-box").defaultStrength, box.filmStrength, 0f)
        // From then on the strength is the user's again.
        val halved = box.copy(filmStrength = 0.5f).withFilm(camera("cam-box"), camera("cam-tape"))
        assertEquals(0.5f, halved.filmStrength, 0f)
    }

    private fun camera(id: String): FilmProfile = catalog.cameras.first { it.id == id }

    /** Tests run in the app folder in Gradle and one level higher in some editors. */
    private fun find(path: String): File =
        listOf(File(path), File("app", path)).firstOrNull { it.exists() }
            ?: error("Could not find $path from ${File(".").absolutePath}")
}
