package app.awwcam.nativecamera

import app.awwcam.nativecamera.imaging.DateStamp
import app.awwcam.nativecamera.imaging.FilmProfile
import app.awwcam.nativecamera.imaging.FilmProfileParser
import app.awwcam.nativecamera.imaging.gl.FilmDetail
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.util.Calendar

class FilmDetailTest {

    private val cameras = FilmProfileParser.parseCameras(find("src/main/assets/cameras.json").readText()).cameras
    private val looks = FilmProfileParser.parseCatalog(find("src/main/assets/film_profiles.json").readText()).profiles

    @Test
    fun `an old camera has as few pixels as it had back then`() {
        val webcam = camera("cam-webcam")
        val grade = FilmDetail.gradeSize(3_000, 4_000, webcam)
        assertEquals(440, grade.width)
        assertEquals(3f / 4f, grade.width.toFloat() / grade.height, 0.01f)
        // The photo itself is still large enough to post.
        assertEquals(1_600, FilmDetail.photoSize(3_000, 4_000, webcam).shortSide)
    }

    @Test
    fun `nothing is ever enlarged`() {
        for (profile in cameras + looks) {
            assertEquals(FilmDetail.Size(300, 200), FilmDetail.gradeSize(300, 200, profile))
            val photo = FilmDetail.photoSize(4_000, 3_000, profile)
            assertTrue("${profile.id}: $photo", photo.width <= 4_000 && photo.shortSide >= 1_500)
        }
    }

    @Test
    fun `a natural look keeps every pixel of the phone`() {
        val natural = looks.first { it.category == "natural" }
        assertEquals(FilmDetail.Size(6_000, 8_000), FilmDetail.photoSize(6_000, 8_000, natural))
    }

    @Test
    fun `soft edges look the same in the smaller live picture`() {
        val camera = camera("cam-steel-shot")
        assertEquals(1f, FilmDetail.effectScale(camera.detail, camera.detail * 2, camera), 0f)
        assertEquals(0.5f, FilmDetail.effectScale(camera.detail / 2, camera.detail, camera), 0.001f)
        assertEquals(1f, FilmDetail.effectScale(100, 100, looks.first()), 0f)
    }

    @Test
    fun `the date is written the way old cameras did`() {
        val newYear = Calendar.getInstance().apply { set(2027, Calendar.JANUARY, 1, 12, 0) }
        assertEquals("'27 01 01", DateStamp.text(newYear.timeInMillis))
    }

    private fun camera(id: String): FilmProfile = cameras.first { it.id == id }

    /** Tests run in the app folder in Gradle and one level higher in some editors. */
    private fun find(path: String): File =
        listOf(File(path), File("app", path)).firstOrNull { it.exists() }
            ?: error("Could not find $path from ${File(".").absolutePath}")
}
